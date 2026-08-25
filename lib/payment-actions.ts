"use server"

// lib/payment-actions.ts — Real PayPal Orders API payment flow.
//
//   startPayPalCheckoutAction  : creates a PayPal order SERVER-SIDE for the
//                                stored database total and returns the
//                                approval URL the browser must visit.
//   capturePayPalPaymentAction : captures the approved PayPal order
//                                SERVER-SIDE and marks the VELOUR order
//                                paid/confirmed ONLY after verifying capture
//                                status, amount, currency and ownership.
//
// SECURITY:
//  - Amount/currency always come from the database order row, never the client.
//  - The PayPal order id used for capture is the one STORED on the VELOUR
//    order during approval, never a client-supplied value.
//  - Ownership enforced via RLS reads (orders_select_own) + SECURITY DEFINER
//    RPCs that re-check auth.uid() = user_id.
//  - No manual "I've Paid" path exists anywhere anymore.
//
// All PayPal failures leave the VELOUR order pending/unpaid.

import { headers } from "next/headers"
import { createAdminClient } from "@insforge/sdk"
import { createInsForgeServerClient } from "./insforge/server"
import {
  capturePayPalOrder,
  createPayPalOrder,
} from "./paypal"

// Admin client for the two guarded payment writes (linking a PayPal order and
// marking paid after verified capture). Ownership is always established FIRST
// via the RLS-scoped server-client read in loadOwnOrder(); the admin updates
// below are additionally constrained to status='pending' AND
// payment_status='unpaid' so cancelled/paid/advanced orders can never be
// touched. There is deliberately NO RPC or policy that lets end users write
// these fields themselves.
function paymentAdminClient() {
  return createAdminClient({
    baseUrl: process.env.NEXT_PUBLIC_INSFORGE_BASE_URL,
    apiKey: process.env.INSFORGE_API_KEY ?? "",
  })
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface OrderRow {
  id: string
  total: string | number
  status: string
  payment_status?: string | null
  payment_method?: string | null
  paypal_order_id?: string | null
}

async function loadOwnOrder(
  orderId: string,
): Promise<{ ok: true; order: OrderRow } | { ok: false; error: string }> {
  const client = await createInsForgeServerClient()
  const { data: authData } = await client.auth.getCurrentUser()
  if (!authData?.user?.id) return { ok: false, error: "Please sign in to continue." }

  // RLS (orders_select_own) makes this return an empty result for any order
  // that is not owned by the signed-in user.
  const { data: rows, error } = await client.database
    .from("orders")
    .select("id, total, status, payment_status, payment_method, paypal_order_id")
    .eq("id", orderId)
    .limit(1)
  if (error || !rows?.length) return { ok: false, error: "Order not found." }
  return { ok: true, order: rows[0] as OrderRow }
}

async function appBaseUrl(): Promise<string> {
  // Prefer an explicit configured origin, else derive from request headers.
  const configured = process.env.NEXT_PUBLIC_APP_URL
  if (configured) return configured.replace(/\/+$/, "")
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")
  return `${proto}://${host}`
}

export interface StartCheckoutResult {
  ok: boolean
  approveUrl?: string
  alreadyPaid?: boolean
  error?: string
}

/** Creates a PayPal order (server-side) and links it to the VELOUR order. */
export async function startPayPalCheckoutAction(
  orderId: string,
): Promise<StartCheckoutResult> {
  if (!UUID_RE.test(orderId)) return { ok: false, error: "Invalid order reference." }

  const loaded = await loadOwnOrder(orderId)
  if (!loaded.ok) return { ok: false, error: loaded.error }
  const order = loaded.order

  if (order.status === "confirmed" && order.payment_status === "paid") {
    return { ok: true, alreadyPaid: true }
  }
  if (
    order.status !== "pending" ||
    order.payment_status !== "unpaid" ||
    order.payment_method !== "paypal"
  ) {
    return { ok: false, error: "This order can no longer be paid online." }
  }

  const base = await appBaseUrl()
  const result = await createPayPalOrder({
    velourOrderId: orderId,
    total: Number(order.total),
    returnUrl: `${base}/payment/return?orderId=${encodeURIComponent(orderId)}`,
    cancelUrl: `${base}/payment/${orderId}?cancelled=1`,
  })
  if (!result.ok || !result.approveUrl || !result.paypalOrderId) {
    console.error("[velour] PayPal checkout creation failed", result.error)
    return {
      ok: false,
      error:
        result.error === "PAYPAL_NOT_CONFIGURED"
          ? "Online payments are temporarily unavailable. Please try again later."
          : "Could not start PayPal checkout. Please try again.",
    }
  }

  // Link the PayPal order to this VELOUR order (guarded write; ownership and
  // eligibility were verified above via the RLS read).
  const admin = paymentAdminClient()
  const { error: linkError } = await admin.database
    .from("orders")
    .update({ paypal_order_id: result.paypalOrderId, paypal_capture_id: null, payment_verified_at: null })
    .eq("id", orderId)
    .eq("status", "pending")
    .eq("payment_status", "unpaid")
  if (linkError) {
    console.error("[velour] linking PayPal order failed", linkError.message ?? "")
    return { ok: false, error: "Could not start PayPal checkout. Please try again." }
  }

  return { ok: true, approveUrl: result.approveUrl }
}

export type CaptureActionResult =
  | { ok: true; outcome: "confirmed" | "already_paid" }
  | { ok: false; error: string; retryable?: boolean }

/**
 * Captures the approved PayPal payment SERVER-SIDE. Called from the return
 * page after PayPal redirects back. Never trusts the browser's claim of
 * success; only a verified COMPLETED capture with matching amount/currency
 * moves the VELOUR order to paid/confirmed.
 */
export async function capturePayPalPaymentAction(
  orderId: string,
): Promise<CaptureActionResult> {
  if (!UUID_RE.test(orderId)) return { ok: false, error: "Invalid order reference." }

  const loaded = await loadOwnOrder(orderId)
  if (!loaded.ok) return { ok: false, error: loaded.error }
  const order = loaded.order

  if (order.status === "confirmed" && order.payment_status === "paid") {
    return { ok: true, outcome: "already_paid" }
  }
  if (order.status !== "pending" || order.payment_status !== "unpaid") {
    return { ok: false, error: "This order can no longer be confirmed as paid." }
  }
  if (!order.paypal_order_id) {
    return { ok: false, error: "PayPal checkout was not started for this order.", retryable: true }
  }

  const capture = await capturePayPalOrder(order.paypal_order_id)

  if (capture.outcome === "captured") {
    // Verify the captured amount EXACTLY matches the authoritative database
    // total, in USD. Any mismatch → refuse to mark paid.
    const expected = Number(order.total).toFixed(2)
    if (capture.currency !== "USD" || capture.amount !== expected) {
      console.error(
        "[velour] PAYMENT AMOUNT MISMATCH — refusing confirmation",
        `order=${orderId} expected=${expected}USD got=${capture.amount}${capture.currency}`,
      )
      return {
        ok: false,
        error: "The PayPal payment amount did not match your order. Our team will review it manually.",
      }
    }

    // Guarded write: only a pending/unpaid order can transition, so repeated
    // captures or webhook races are no-ops. Ownership was verified above.
    const admin = paymentAdminClient()
    const { data: updated, error: updError } = await admin.database
      .from("orders")
      .update({
        status: "confirmed",
        payment_status: "paid",
        paypal_order_id: order.paypal_order_id,
        paypal_capture_id: capture.captureId,
        payment_verified_at: new Date().toISOString(),
      })
      .eq("id", orderId)
      .eq("status", "pending")
      .eq("payment_status", "unpaid")
      .select("id")
    if (updError) {
      console.error("[velour] confirm update failed", updError.message ?? "")
      return { ok: false, error: "Payment could not be recorded. Please contact support." }
    }
    if (Array.isArray(updated) && updated.length > 0) {
      return { ok: true, outcome: "confirmed" }
    }
    // Zero rows updated: either already paid (idempotent success) or the order
    // became ineligible in the meantime.
    const recheck = await loadOwnOrder(orderId)
    if (
      recheck.ok &&
      recheck.order.status === "confirmed" &&
      recheck.order.payment_status === "paid"
    ) {
      return { ok: true, outcome: "already_paid" }
    }
    return { ok: false, error: "This order can no longer be confirmed as paid." }
  }

  if (capture.outcome === "declined") {
    return {
      ok: false,
      error: "Your payment method was declined by PayPal. You can try again.",
      retryable: true,
    }
  }
  if (capture.outcome === "already_captured_paypal_side") {
    // Money moved on PayPal's side but we could not read the capture details;
    // do NOT mark paid without verification. Webhook/manual reconciliation handles this.
    console.error("[velour] PayPal reports already captured but details unavailable", orderId)
    return {
      ok: false,
      error: "We could not verify this payment automatically. If you were charged, our team will reconcile it shortly.",
    }
  }
  return { ok: false, error: "Payment could not be completed. Your order is still pending.", retryable: true }
}
