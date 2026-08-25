// app/api/webhooks/paypal/route.ts — PayPal webhook receiver.
//
// SECURITY:
//  - Every event is verified against PayPal's official
//    /v1/notifications/verify-webhook-signature API using PAYPAL_WEBHOOK_ID.
//    Unverifiable or invalid events are rejected (HTTP 400/503) and NEVER
//    applied to the database.
//  - Processing is idempotent: the state machine only allows
//    pending/unpaid -> confirmed/paid, so duplicate deliveries are no-ops.
//  - Amount + currency are re-checked against the database total.
//
// MANUAL CONFIGURATION REQUIRED (documented, not pretend-configured):
//  1. Create a webhook in the PayPal developer dashboard pointing to
//     https://n5qeuai3.insforge.site/api/webhooks/paypal
//     subscribed to at least: PAYMENT.CAPTURE.COMPLETED.
//  2. Copy its webhook ID into deployment env var PAYPAL_WEBHOOK_ID.
//  Until PAYPAL_WEBHOOK_ID is set, this endpoint rejects all events.

import { NextResponse } from "next/server"
import { createAdminClient } from "@insforge/sdk"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function apiBase(): string {
  const env = (process.env.PAYPAL_ENVIRONMENT ?? "sandbox").toLowerCase()
  return env === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com"
}

async function paypalToken(): Promise<string | null> {
  const id = process.env.PAYPAL_CLIENT_ID
  const secret = process.env.PAYPAL_CLIENT_SECRET
  if (!id || !secret) return null
  try {
    const res = await fetch(`${apiBase()}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
      cache: "no-store",
    })
    if (!res.ok) return null
    const json = (await res.json()) as { access_token?: string }
    return json.access_token ?? null
  } catch {
    return null
  }
}

async function verifySignature(
  rawBody: string,
  headers: Headers,
): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID
  if (!webhookId) {
    console.error("[paypal-webhook] PAYPAL_WEBHOOK_ID not configured — rejecting event")
    return false
  }
  const token = await paypalToken()
  if (!token) return false

  try {
    const res = await fetch(`${apiBase()}/v1/notifications/verify-webhook-signature`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        auth_algo: headers.get("paypal-auth-algo"),
        cert_url: headers.get("paypal-cert-url"),
        transmission_id: headers.get("paypal-transmission-id"),
        transmission_sig: headers.get("paypal-transmission-sig"),
        transmission_time: headers.get("paypal-transmission-time"),
        webhook_id: webhookId,
        webhook_event: JSON.parse(rawBody),
      }),
      cache: "no-store",
    })
    if (!res.ok) return false
    const json = (await res.json()) as { verification_status?: string }
    return json.verification_status === "SUCCESS"
  } catch {
    return false
  }
}

interface CaptureResource {
  id?: string
  status?: string
  amount?: { value?: string; currency_code?: string }
  custom_id?: string
  supplementary_data?: { related_ids?: { order_id?: string } }
}

export async function POST(request: Request) {
  let rawBody: string
  try {
    rawBody = await request.text()
  } catch {
    return NextResponse.json({ error: "invalid request" }, { status: 400 })
  }

  const valid = await verifySignature(rawBody, request.headers)
  if (!valid) {
    // Never process unverified events.
    return NextResponse.json({ error: "verification failed" }, { status: 400 })
  }

  let event: { event_type?: string; resource?: CaptureResource }
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 })
  }

  // Reconcile completed captures that the browser return flow missed.
  if (event.event_type === "PAYMENT.CAPTURE.COMPLETED" && event.resource?.status === "COMPLETED") {
    const orderId = event.resource.custom_id ?? ""
    const captureAmount = event.resource.amount?.value
    const captureCurrency = event.resource.amount?.currency_code
    const captureId = event.resource.id
    const paypalOrderId = event.resource.supplementary_data?.related_ids?.order_id ?? null

    if (UUID_RE.test(orderId) && captureId && captureAmount && captureCurrency) {
      try {
        const admin = createAdminClient({
          baseUrl: process.env.NEXT_PUBLIC_INSFORGE_BASE_URL,
          apiKey: process.env.INSFORGE_API_KEY ?? "",
        })
        const { data: rows } = await admin.database
          .from("orders")
          .select("id, total, status, payment_status")
          .eq("id", orderId)
          .limit(1)
        const order = rows?.[0] as
          | { id: string; total: string | number; status: string; payment_status: string }
          | undefined

        if (
          order &&
          Number(order.total).toFixed(2) === captureAmount &&
          captureCurrency === "USD" &&
          order.status === "pending" &&
          order.payment_status === "unpaid"
        ) {
          // Admin write (no JWT) intentionally bypasses user transition rules;
          // the WHERE clause below is the safety boundary. Idempotent by design.
          const { error } = await admin.database
            .from("orders")
            .update({
              status: "confirmed",
              payment_status: "paid",
              paypal_capture_id: captureId,
              ...(paypalOrderId ? { paypal_order_id: paypalOrderId } : {}),
            })
            .eq("id", orderId)
            .eq("status", "pending")
            .eq("payment_status", "unpaid")
          if (error) console.error("[paypal-webhook] reconcile update failed", error)
        }
      } catch (err) {
        console.error("[paypal-webhook] processing failure", err instanceof Error ? err.message : "")
        // Return 200 anyway? No — signal retry to PayPal for transient issues.
        return NextResponse.json({ error: "processing failed" }, { status: 500 })
      }
    }
  }

  // All other verified event types: acknowledged, nothing to do.
  return NextResponse.json({ received: true })
}
