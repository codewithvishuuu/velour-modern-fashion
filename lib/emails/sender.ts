// lib/emails/sender.ts — Server-only transactional email seam.
//
// This is the SINGLE place that talks to the InsForge email service
// (insforge.emails.send). It is deliberately thin and honest:
//
//  1. Idempotency: every logical email is keyed by (email_type, reference_id)
//     in the `email_logs` table (unique constraint). A retry for the same
//     key is a no-op — a page refresh or a duplicated request can never send
//     the same email twice.
//  2. Honest capability: if the current plan does not support custom email,
//     the backend rejects the send and we record status='failed' with the
//     exact error. We NEVER fake success, and we NEVER mark an email as sent
//     unless the backend actually accepted/queued it.
//  3. Failure isolation: the caller's transaction (an order insert, an order
//     cancellation) is committed BEFORE this module runs. If email delivery
//     fails, we return an error result and log it — we never roll back the
//     caller's data, and the UI keeps showing success.
//
// Never import this module from client components.

import { createAdminClient } from "@insforge/sdk"

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL
const apiKey = process.env.INSFORGE_API_KEY

export interface EmailSendResult {
  /** True when an attempt was made (false when idempotently skipped). */
  attempted: boolean
  /** True ONLY when the InsForge email service accepted/queued the send. */
  sent: boolean
  /** True when this email was already attempted previously (no-op). */
  skipped: boolean
  errorMessage?: string
  errorCode?: string
}

function createAdmin() {
  if (!baseUrl) throw new Error("NEXT_PUBLIC_INSFORGE_BASE_URL is not configured")
  if (!apiKey) throw new Error("INSFORGE_API_KEY is not configured for server-side email")
  return createAdminClient({ baseUrl, apiKey })
}

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const e = err as { statusCode?: number; message?: string; error?: string }
  return (
    e.statusCode === 409 ||
    /duplicate|unique|already exists/i.test(e.message ?? "") ||
    /duplicate|unique/i.test(e.error ?? "")
  )
}

function safeErrorMessage(err: unknown): { message?: string; code?: string } {
  if (!err || typeof err !== "object") return { message: String(err ?? "Unknown email error") }
  const e = err as { message?: string; error?: string; statusCode?: number }
  return {
    message: e.message || e.error || "Unknown email error",
    code: e.error || (e.statusCode ? `HTTP_${e.statusCode}` : undefined),
  }
}

/**
 * True ONLY for the known InsForge plan limitation: the custom email service
 * is not part of the current plan. This is an expected, non-blocking condition
 * (orders/cancellations must never depend on email delivery), so callers and
 * logs treat it as informational instead of an error.
 */
export function isEmailServiceUnavailable(err?: { errorMessage?: string; errorCode?: string } | null): boolean {
  if (!err) return false
  return (
    err.errorCode === "EMAIL_SERVICE_UNAVAILABLE" ||
    /FORBIDDEN|HTTP_403/i.test(err.errorCode ?? "") ||
    /not available for .*plan|custom email service/i.test(err.errorMessage ?? "")
  )
}

/**
 * Send one transactional email with database-backed idempotency.
 *
 * @param type          logical email type, e.g. "order_confirmation"
 * @param referenceId   business key for idempotency, e.g. the order id
 * @param to            recipient address
 * @param subject       email subject
 * @param html          rendered HTML body (see lib/emails/templates.ts)
 */
export async function sendTransactionalEmail(input: {
  type: string
  referenceId: string
  to: string
  subject: string
  html: string
}): Promise<EmailSendResult> {
  const { type, referenceId, to, subject, html } = input
  if (!to) {
    return { attempted: false, sent: false, skipped: false, errorMessage: "No recipient email provided" }
  }

  const admin = createAdmin()

  // 1. Reserve the idempotency row. Unique (type, reference_id) means a
  //    concurrent or repeated request can only ever insert once.
  const insert = await admin.database
    .from("email_logs")
    .insert({
      email_type: type,
      reference_id: referenceId,
      recipient: to,
      subject,
      status: "queued",
    })
  if (insert?.error) {
    if (isUniqueViolation(insert.error)) {
      // Already attempted this logical email — never send it again.
      return { attempted: false, sent: false, skipped: true }
    }
    // We couldn't record the attempt at all; log and fail open (do not send).
    const { message } = safeErrorMessage(insert.error)
    console.error(`[velour-email] failed to record attempt ${type}/${referenceId}: ${message}`)
    return { attempted: false, sent: false, skipped: false, errorMessage: message }
  }

  // 2. Attempt the real send through the InsForge email service.
  const send = await admin.emails.send({
    to,
    subject,
    html,
    from: "VELOUR",
  })

  if (send?.error) {
    const { message, code } = safeErrorMessage(send.error)
    const unavailable = isEmailServiceUnavailable({ errorMessage: message, errorCode: code })
    // Record the failure honestly. Do NOT mark sent.
    await admin.database
      .from("email_logs")
      .update({ status: "failed", error_message: message?.slice(0, 2000) })
      .eq("email_type", type)
      .eq("reference_id", referenceId)
    if (unavailable) {
      // Known plan limitation — expected, non-blocking; informational only.
      console.warn(
        `[velour-email] ${type} (${referenceId}) not sent to ${to}: email service unavailable on current plan (order/cancellation unaffected)`,
      )
    } else {
      console.error(`[velour-email] ${type} (${referenceId}) failed to send to ${to}: ${message}`)
    }
    return {
      attempted: true,
      sent: false,
      skipped: false,
      errorMessage: message,
      errorCode: unavailable ? "EMAIL_SERVICE_UNAVAILABLE" : code,
    }
  }

  // 3. Backend accepted/queued the message — only now mark it sent.
  await admin.database
    .from("email_logs")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("email_type", type)
    .eq("reference_id", referenceId)
  return { attempted: true, sent: true, skipped: false }
}
