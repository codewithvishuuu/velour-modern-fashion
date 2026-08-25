import "server-only"

// lib/paypal.ts — Server-only PayPal Orders REST API client (official v2 API).
//
// SECURITY: this module must never be imported from a Client Component
// ("server-only" enforces it at build time). PAYPAL_CLIENT_ID /
// PAYPAL_CLIENT_SECRET are read here and never leave the server; no token or
// secret is returned to callers — only safe, application-level results.

const API_BASES = {
  sandbox: "https://api-m.sandbox.paypal.com",
  live: "https://api-m.paypal.com",
} as const

type PayPalEnv = keyof typeof API_BASES

function apiBase(): string {
  const env = (process.env.PAYPAL_ENVIRONMENT ?? "sandbox").toLowerCase()
  return API_BASES[(env as PayPalEnv) in API_BASES ? (env as PayPalEnv) : "sandbox"]
}

export function isPayPalConfigured(): boolean {
  return Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET)
}

// ---------------------------------------------------------------------------
// Access token (cached, refreshed ahead of expiry, retried once on 401)
// ---------------------------------------------------------------------------

let cachedToken: { value: string; expiresAt: number } | null = null

async function fetchAccessToken(): Promise<string> {
  const id = process.env.PAYPAL_CLIENT_ID
  const secret = process.env.PAYPAL_CLIENT_SECRET
  if (!id || !secret) throw new Error("PAYPAL_NOT_CONFIGURED")

  const res = await fetch(`${apiBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  })
  if (!res.ok) {
    console.error("[paypal] token request failed", res.status)
    throw new Error("PAYPAL_AUTH_FAILED")
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number }
  if (!json.access_token || !json.expires_in) throw new Error("PAYPAL_AUTH_FAILED")
  // Refresh 60s before actual expiry.
  cachedToken = {
    value: json.access_token,
    expiresAt: Date.now() + (json.expires_in - 60) * 1000,
  }
  return json.access_token
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value
  return fetchAccessToken()
}

async function paypalFetch(
  path: string,
  init: RequestInit,
): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const doFetch = async (token: string) =>
    fetch(`${apiBase()}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    })

  let token = await getAccessToken()
  let res = await doFetch(token)
  // Expired/invalidated token → refresh once and retry.
  if (res.status === 401) {
    cachedToken = null
    token = await fetchAccessToken()
    res = await doFetch(token)
  }
  let json: Record<string, unknown> | null = null
  try {
    json = (await res.json()) as Record<string, unknown>
  } catch {
    // Non-JSON response body.
  }
  return { status: res.status, json }
}

// ---------------------------------------------------------------------------
// Orders API operations. All return safe application-level results; raw
// PayPal payloads are logged only in abbreviated, non-sensitive form.
// ---------------------------------------------------------------------------

export interface CreateOrderResult {
  ok: boolean
  approveUrl?: string
  paypalOrderId?: string
  error?: "PAYPAL_NOT_CONFIGURED" | "PAYPAL_REQUEST_FAILED" | "PAYPAL_UNEXPECTED"
}

function extractApproveUrl(json: Record<string, unknown> | null): string | null {
  const links = (json?.links ?? []) as { rel?: string; href?: string }[]
  return links.find((l) => l.rel === "approve")?.href ?? null
}

/** Creates a CAPTURE-intent PayPal order for an exact USD amount. */
export async function createPayPalOrder(input: {
  velourOrderId: string
  total: number
  returnUrl: string
  cancelUrl: string
}): Promise<CreateOrderResult> {
  if (!isPayPalConfigured()) return { ok: false, error: "PAYPAL_NOT_CONFIGURED" }

  const value = input.total.toFixed(2)
  if (!Number.isFinite(input.total) || input.total <= 0) {
    return { ok: false, error: "PAYPAL_UNEXPECTED" }
  }

  try {
    const { status, json } = await paypalFetch("/v2/checkout/orders", {
      method: "POST",
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [
          {
            custom_id: input.velourOrderId,
            invoice_id: `velour-${input.velourOrderId}-${Date.now()}`,
            amount: { currency_code: "USD", value },
            description: "VELOUR order",
          },
        ],
        application_context: {
          brand_name: "VELOUR",
          shipping_preference: "NO_SHIPPING",
          user_action: "PAY_NOW",
          return_url: input.returnUrl,
          cancel_url: input.cancelUrl,
        },
      }),
    })
    if (status !== 201 || !json?.id) {
      console.error("[paypal] create order failed", status)
      return { ok: false, error: "PAYPAL_REQUEST_FAILED" }
    }
    const approveUrl = extractApproveUrl(json)
    if (!approveUrl) return { ok: false, error: "PAYPAL_UNEXPECTED" }
    return { ok: true, approveUrl, paypalOrderId: String(json.id) }
  } catch (err) {
    console.error("[paypal] create order network failure", err instanceof Error ? err.message : "")
    return { ok: false, error: "PAYPAL_REQUEST_FAILED" }
  }
}

export type CaptureOutcome =
  | { outcome: "captured"; captureId: string; amount: string; currency: string }
  | { outcome: "declined" | "already_captured_paypal_side" | "failed" }

/**
 * Captures an approved PayPal order SERVER-SIDE and returns the verified
 * capture details on success. Never throws; classifies failures so callers
 * keep the VELOUR order pending/unpaid.
 */
export async function capturePayPalOrder(paypalOrderId: string): Promise<CaptureOutcome> {
  try {
    const { status, json } = await paypalFetch(
      `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
      { method: "POST", body: "{}" },
    )

    if (status === 201) {
      const pu = (json?.purchase_units ?? []) as Array<{
        payments?: { captures?: Array<{ id?: string; status?: string; amount?: { value?: string; currency_code?: string } }> }
      }>
      const capture = pu[0]?.payments?.captures?.[0]
      if (
        capture?.status === "COMPLETED" &&
        capture.id &&
        capture.amount?.value &&
        capture.amount.currency_code
      ) {
        return {
          outcome: "captured",
          captureId: capture.id,
          amount: capture.amount.value,
          currency: capture.amount.currency_code,
        }
      }
      return { outcome: "failed" }
    }

    // Order already captured previously (duplicate/replay).
    if (status === 422) {
      const details = (json?.details ?? []) as Array<{ issue?: string }>
      const issue = details[0]?.issue ?? ""
      if (/ORDER_ALREADY_CAPTURED|CAPTURED/i.test(issue)) {
        return { outcome: "already_captured_paypal_side" }
      }
      if (/INSTRUMENT_DECLINED/i.test(issue)) {
        return { outcome: "declined" }
      }
      return { outcome: "failed" }
    }

    return { outcome: "failed" }
  } catch (err) {
    console.error("[paypal] capture network failure", err instanceof Error ? err.message : "")
    return { outcome: "failed" }
  }
}
