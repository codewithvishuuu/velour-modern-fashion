"use server"

// lib/email-actions.ts — Server actions that trigger transactional emails for
// order events. These run AFTER the order transaction has committed:
//
//  - sendOrderConfirmationEmailAction is called only after the order row was
//    successfully inserted.
//  - sendCancellationEmailAction is called only after the order was
//    successfully cancelled.
//
// Email failure never rolls back the order — it is logged and surfaced as a
// non-fatal result. Idempotency is enforced by lib/emails/sender.ts via the
// email_logs unique key, so a refresh or retried request cannot re-send.

import { createInsForgeServerClient } from "./insforge/server"
import { sendTransactionalEmail } from "./emails/sender"
import {
  orderCancellationEmail,
  orderConfirmationEmail,
  type OrderEmailData,
} from "./emails/templates"

export interface EmailActionResult {
  ok: boolean
  sent?: boolean
  skipped?: boolean
  attempted?: boolean
  error?: string
  code?: string
}

function serializeResult(r: {
  attempted: boolean
  sent: boolean
  skipped: boolean
  errorMessage?: string
  errorCode?: string
}): EmailActionResult {
  return {
    ok: r.sent || r.skipped,
    sent: r.sent,
    skipped: r.skipped,
    attempted: r.attempted,
    error: r.errorMessage,
    code: r.errorCode,
  }
}

export async function sendOrderConfirmationEmailAction(
  orderId: string,
): Promise<EmailActionResult> {
  if (!orderId) return { ok: false, error: "Missing order id" }
  const client = await createInsForgeServerClient()
  const { data: authData } = await client.auth.getCurrentUser()
  if (!authData?.user?.id) return { ok: false, error: "Not signed in" }

  // RLS (orders_select_own) guarantees only the order's owner can read it.
  const { data: rows, error } = await client.database
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .limit(1)
  if (error) return { ok: false, error: "Could not read the order" }
  const order = rows?.[0] as OrderEmailData | undefined
  if (!order) return { ok: false, error: "Order not found" }

  const to = order.contact?.email
  if (!to) {
    return { ok: false, error: "Order has no contact email" }
  }

  const { subject, html } = orderConfirmationEmail(order)
  const result = await sendTransactionalEmail({
    type: "order_confirmation",
    referenceId: orderId,
    to,
    subject,
    html,
  })
  return serializeResult(result)
}

export async function sendCancellationEmailAction(
  orderId: string,
): Promise<EmailActionResult> {
  if (!orderId) return { ok: false, error: "Missing order id" }
  const client = await createInsForgeServerClient()
  const { data: authData } = await client.auth.getCurrentUser()
  if (!authData?.user?.id) return { ok: false, error: "Not signed in" }

  const { data: rows, error } = await client.database
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .limit(1)
  if (error) return { ok: false, error: "Could not read the order" }
  const order = rows?.[0] as OrderEmailData | undefined
  if (!order) return { ok: false, error: "Order not found" }

  // Only send a cancellation email for an order that is actually cancelled.
  if (order.status !== "cancelled") {
    return { ok: false, error: "Order is not cancelled" }
  }

  const to = order.contact?.email
  if (!to) {
    return { ok: false, error: "Order has no contact email" }
  }

  const { subject, html } = orderCancellationEmail(order)
  const result = await sendTransactionalEmail({
    type: "order_cancellation",
    referenceId: `cancel:${orderId}`,
    to,
    subject,
    html,
  })
  return serializeResult(result)
}
