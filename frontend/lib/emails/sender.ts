import "server-only"

// lib/emails/sender.ts - Server-only transactional email seam.
//
//  1. Idempotency: every logical email is keyed by (email_type, reference_id)
//     in the `email_logs` table (unique constraint). A retry for the same
//     key is a no-op.
//  2. Honest capability: if no email provider is configured or the provider
//     rejects the send, we record status='failed' and NEVER mark it sent.
//  3. Failure isolation: callers keep their committed order data regardless of
//     email delivery failures.

import { createSupabaseAdminClient } from "../supabase/admin"

export interface EmailSendResult {
  /** True when an attempt was made (false when idempotently skipped). */
  attempted: boolean
  /** True ONLY when the email provider accepted the message. */
  sent: boolean
  /** True when this email was already attempted previously (no-op). */
  skipped: boolean
  errorMessage?: string
  errorCode?: string
}

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const e = err as { code?: string; message?: string }
  return e.code === "23505" || /duplicate|unique|already exists/i.test(e.message ?? "")
}

function safeErrorMessage(err: unknown): { message?: string; code?: string } {
  if (!err || typeof err !== "object") return { message: String(err ?? "Unknown email error") }
  const e = err as { message?: string; code?: string; status?: number }
  return {
    message: e.message || "Unknown email error",
    code: e.code || (e.status ? `HTTP_${e.status}` : undefined),
  }
}

/**
 * True when email delivery is not configured (or unavailable on the current
 * plan). Callers treat this as informational/non-blocking.
 */
export function isEmailServiceUnavailable(err?: { errorMessage?: string; errorCode?: string } | null): boolean {
  if (!err) return false
  return (
    err.errorCode === "EMAIL_SERVICE_UNAVAILABLE" ||
    /RESEND_API_KEY|not configured|not available/i.test(err.errorMessage ?? "")
  )
}

export interface DeliverEmailInput {
  to: string
  subject: string
  html: string
}

/** Low-level Resend delivery. Does not write email_logs. */
export async function deliverEmail(
  input: DeliverEmailInput,
): Promise<{ sent: boolean; errorMessage?: string; errorCode?: string }> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    return {
      sent: false,
      errorMessage: "Email delivery is not configured (RESEND_API_KEY is missing)",
      errorCode: "EMAIL_SERVICE_UNAVAILABLE",
    }
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "VELOUR <onboarding@resend.dev>",
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
      cache: "no-store",
    })
    if (!res.ok) {
      const body = await res.text().catch(() => "")
      return {
        sent: false,
        errorMessage: `Email provider rejected send (HTTP ${res.status})${body ? `: ${body.slice(0, 500)}` : ""}`,
        errorCode: `HTTP_${res.status}`,
      }
    }
    return { sent: true }
  } catch (err) {
    return {
      sent: false,
      errorMessage: err instanceof Error ? err.message : String(err),
      errorCode: "EMAIL_NETWORK",
    }
  }
}

/**
 * Send one transactional email with database-backed idempotency.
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

  const admin = createSupabaseAdminClient()

  // 1. Reserve the idempotency row. Unique (type, reference_id) means a
  //    concurrent or repeated request can only ever insert once.
  const insert = await admin
    .from("email_logs")
    .insert({
      email_type: type,
      reference_id: referenceId,
      recipient: to,
      subject,
      status: "queued",
    })
  if (insert.error) {
    if (isUniqueViolation(insert.error)) {
      return { attempted: false, sent: false, skipped: true }
    }
    const { message } = safeErrorMessage(insert.error)
    console.error(`[velour-email] failed to record attempt ${type}/${referenceId}: ${message}`)
    return { attempted: false, sent: false, skipped: false, errorMessage: message }
  }

  // 2. Attempt delivery through the configured provider.
  const send = await deliverEmail({ to, subject, html })
  if (!send.sent) {
    const message = send.errorMessage ?? "Email delivery failed"
    await admin
      .from("email_logs")
      .update({ status: "failed", error_message: message.slice(0, 2000) })
      .eq("email_type", type)
      .eq("reference_id", referenceId)
    const unavailable = isEmailServiceUnavailable({
      errorMessage: message,
      errorCode: send.errorCode,
    })
    if (unavailable) {
      console.warn(
        `[velour-email] ${type} (${referenceId}) not sent to ${to}: email delivery is not configured`,
      )
    } else {
      console.error(`[velour-email] ${type} (${referenceId}) failed to send to ${to}: ${message}`)
    }
    return {
      attempted: true,
      sent: false,
      skipped: false,
      errorMessage: message,
      errorCode: unavailable ? "EMAIL_SERVICE_UNAVAILABLE" : send.errorCode,
    }
  }

  // 3. Provider accepted the message - only now mark it sent.
  await admin
    .from("email_logs")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("email_type", type)
    .eq("reference_id", referenceId)
  return { attempted: true, sent: true, skipped: false }
}
