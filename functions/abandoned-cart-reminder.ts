// functions/abandoned-cart-reminder.ts — InsForge edge function.
//
// Scheduled (or manual) processor for abandoned-cart / abandoned-checkout
// reminders. Runs with the service-role admin client; never exposes email
// credentials to the browser.
//
// Behavior (per authenticated user):
//   - A user with cart rows is "abandoned" once their cart has been inactive.
//   - Reminder #1 fires ~2h after the current abandonment cycle starts.
//   - Reminder #2 fires ~24h after the cycle starts (only if #1 was sent).
//   - Max 2 reminders per cycle.
//   - A new abandonment cycle starts whenever the cart changes again.
//   - Reminders stop when the cart is emptied or the user completes an order.
//   - Idempotent: reminder_1_sent_at / reminder_2_sent_at gate each reminder,
//     so running the job twice (or a re-run) never sends a duplicate.
//   - Honest delivery: an email is only recorded as sent when the InsForge
//     email service actually accepted it. On the free plan the email service
//     rejects sends — we log the exact error and DO NOT mark the reminder as
//     sent, so reminders resume automatically once the capability exists.
//
// Invocation (controlled test clock):
//   POST /functions/abandoned-cart-reminder   body: { "now": "<ISO date>" }

import { createAdminClient } from "npm:@insforge/sdk"

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

const REMINDER_1_MS = 2 * 60 * 60 * 1000 // ~2 hours
const REMINDER_2_MS = 24 * 60 * 60 * 1000 // ~24 hours

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  })
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function money(value: number | string | undefined): string {
  const n = Number(value ?? 0)
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n)
}

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const e = err as { statusCode?: number; message?: string }
  return e.statusCode === 409 || /duplicate|unique/i.test(e.message ?? "")
}

function emailShell(preheader: string, body: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>VELOUR — ${esc(preheader)}</title></head>
<body style="margin:0;padding:0;background-color:#f4f1ec;">
<span style="display:none;visibility:hidden;opacity:0;color:transparent;height:0;width:0;font-size:0;">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f1ec;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e4ddd3;border-radius:4px;">
<tr><td align="center" style="padding:32px 24px 8px;background-color:#16130f;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:30px;letter-spacing:.32em;color:#ffffff;">VELOUR</div>
<div style="font-family:Arial,sans-serif;font-size:10px;letter-spacing:.24em;color:#c9bdaa;margin-top:8px;">MODERN FASHION</div>
</td></tr>
${body}
<tr><td align="center" style="padding:28px 24px;background-color:#16130f;">
<div style="font-family:Arial,sans-serif;font-size:11px;color:#c9bdaa;line-height:1.8;">
VELOUR · Premium modern fashion<br/>
<a href="https://n5qeuai3.insforge.site/cart" style="color:#e4ddd3;text-decoration:none;">Return to your bag</a>
</div></td></tr>
</table></td></tr></table></body></html>`
}

function reminderHtml(input: {
  firstName: string
  items: Array<{ name: string; image?: string | null; size?: string; quantity: number; unit_price: number }>
  cartTotal: number
  reminderNumber: 1 | 2
}): string {
  const subject =
    input.reminderNumber === 1
      ? "You left something behind at VELOUR"
      : "Still thinking about your VELOUR pieces?"
  const heading = input.reminderNumber === 1 ? "Your bag is waiting." : "A gentle reminder."
  const intro =
    input.reminderNumber === 1
      ? "You added pieces to your VELOUR bag but didn't complete your order. They're still reserved for you."
      : "Your VELOUR bag is still holding the pieces you loved. We're here whenever you're ready."
  const rows = input.items
    .map((item) => {
      const img = item.image
        ? `<td width="72" style="padding:10px 0 10px 24px;"><img src="${esc(item.image)}" alt="" width="48" height="60" style="width:48px;height:60px;object-fit:cover;border:1px solid #e4ddd3;border-radius:2px;display:block;"/></td>`
        : `<td width="24"></td>`
      return `<tr>${img}
        <td style="padding:10px 8px;font-family:Arial,sans-serif;font-size:13px;color:#16130f;vertical-align:top;">
          <div style="font-weight:600;">${esc(item.name)}</div>
          ${item.size ? `<div style="color:#8a8172;font-size:12px;">Size ${esc(item.size)}</div>` : ""}
          <div style="color:#8a8172;font-size:12px;">Qty ${item.quantity}</div>
        </td>
        <td align="right" style="padding:10px 24px 10px 8px;font-family:Arial,sans-serif;font-size:13px;color:#16130f;vertical-align:top;white-space:nowrap;">${money(item.unit_price * item.quantity)}</td>
      </tr>`
    })
    .join("")
  const body = `
<tr><td style="padding:28px 24px 8px;font-family:Arial,sans-serif;">
<p style="margin:0 0 6px;font-size:13px;color:#8a8172;">Dear ${esc(input.firstName)},</p>
<h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:26px;color:#16130f;">${esc(heading)}</h1>
<p style="margin:0;font-size:14px;color:#16130f;line-height:1.7;">${intro}</p>
<p style="margin:12px 0 0;font-size:13px;color:#8a8172;">Free worldwide shipping on orders over $75.</p>
</td></tr>
<tr><td style="padding:0 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e4ddd3;border-bottom:1px solid #e4ddd3;">${rows}</table></td></tr>
<tr><td style="padding:14px 24px;font-family:Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="font-size:13px;color:#8a8172;">Bag total</td>
<td align="right" style="font-size:14px;font-weight:600;color:#16130f;">${money(input.cartTotal)}</td>
</tr></table>
</td></tr>
<tr><td align="center" style="padding:8px 24px 8px;">
<a href="https://n5qeuai3.insforge.site/cart" style="display:inline-block;background-color:#16130f;color:#ffffff;font-family:Arial,sans-serif;font-size:13px;letter-spacing:.18em;text-transform:uppercase;text-decoration:none;padding:15px 36px;border-radius:2px;">Return to Your Bag</a>
</td></tr>
<tr><td style="padding:0 24px 28px;font-family:Arial,sans-serif;font-size:13px;color:#8a8172;line-height:1.7;">
No pressure — these reminders are just a courtesy. You can clear your bag anytime, and we'll stop writing.
</td></tr>`
  return emailShell(subject, body)
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS })

  const baseUrl = Deno.env.get("INSFORGE_BASE_URL")
  const apiKey = Deno.env.get("API_KEY")
  if (!baseUrl || !apiKey) {
    return json({ error: "INSFORGE_BASE_URL / API_KEY not configured on the function" }, 500)
  }
  const admin = createAdminClient({ baseUrl, apiKey })

  // Optional controlled clock for deterministic testing.
  let now = new Date()
  try {
    const body = await req.json().catch(() => null)
    if (body && typeof body.now === "string") {
      const parsed = new Date(body.now)
      if (!Number.isNaN(parsed.getTime())) now = parsed
    }
  } catch {
    /* default to real clock */
  }
  const nowMs = now.getTime()

  const stats = {
    cartUsers: 0,
    cyclesStarted: 0,
    cyclesReset: 0,
    cyclesStopped: 0,
    reminder1Sent: 0,
    reminder2Sent: 0,
    sendsFailed: 0,
    sendBlockedByPlan: 0,
    errors: 0,
  }

  try {
    // 1. Current cart contents per user.
    const { data: cartRows, error: cartErr } = await admin.database.from("carts").select("*")
    if (cartErr) return json({ error: "cart query failed", detail: String(cartErr.message ?? cartErr) }, 500)

    const byUser = new Map<string, { lastActivity: number; items: Array<{ product_id: string; size: string; quantity: number }> }>()
    const productIds = new Set<string>()
    for (const row of (cartRows ?? []) as Array<{
      user_id: string
      product_id: string
      size: string
      quantity: number
      updated_at: string
    }>) {
      const t = new Date(row.updated_at).getTime()
      let entry = byUser.get(row.user_id)
      if (!entry) {
        entry = { lastActivity: t, items: [] }
        byUser.set(row.user_id, entry)
      }
      entry.lastActivity = Math.max(entry.lastActivity, t)
      entry.items.push({ product_id: row.product_id, size: row.size, quantity: row.quantity })
      productIds.add(row.product_id)
    }
    stats.cartUsers = byUser.size

    // 2. Existing abandonment rows.
    const { data: abRows, error: abErr } = await admin.database
      .from("cart_abandonments")
      .select("*")
    if (abErr) return json({ error: "cart_abandonments query failed", detail: String(abErr.message ?? abErr) }, 500)
    const abByUser = new Map<string, {
      cycle_id: string
      last_activity_at: string
      abandonment_started_at: string
      reminder_1_sent_at: string | null
      reminder_2_sent_at: string | null
    }>()
    for (const row of (abRows ?? []) as Array<{
      user_id: string
      cycle_id: string
      last_activity_at: string
      abandonment_started_at: string
      reminder_1_sent_at: string | null
      reminder_2_sent_at: string | null
    }>) {
      abByUser.set(row.user_id, row)
    }

    // 3. Users whose carts no longer exist (emptied) — stop their cycle.
    for (const userId of abByUser.keys()) {
      if (!byUser.has(userId)) {
        await admin.database.from("cart_abandonments").delete().eq("user_id", userId)
        stats.cyclesStopped++
      }
    }

    if (byUser.size === 0) {
      return json({ ok: true, stats, now: now.toISOString() })
    }

    // 4. Product metadata + user emails/names in bulk.
    const productMap = new Map<string, { name: string; image?: string | null; price: number }>()
    if (productIds.size) {
      const { data: prods } = await admin.database
        .from("products")
        .select("id, name, images, price")
        .in("id", [...productIds])
      for (const p of (prods ?? []) as Array<{ id: string; name: string; images: unknown; price: number }>) {
        const imgs = (p.images ?? {}) as { primary?: string }
        productMap.set(p.id, { name: p.name, image: imgs.primary ?? null, price: Number(p.price) })
      }
    }

    const userIds = [...byUser.keys()]
    const userMap = new Map<string, { email: string; name?: string }>()
    for (const userId of userIds) {
      const { data: recipient } = await admin.database.rpc("velour_reminder_recipient", {
        user_id: userId,
      })
      if (recipient && typeof recipient === "object") {
        const r = recipient as { email?: string; name?: string }
        if (r.email) userMap.set(userId, { email: r.email, name: r.name })
      }
    }

    // 5. Any orders created since a cart's activity stop a cycle (checkout done).
    const ordersByUser = new Map<string, number>()
    if (userIds.length) {
      const { data: orders } = await admin.database
        .from("orders")
        .select("user_id, created_at")
        .in("user_id", userIds)
        .order("created_at", { ascending: false })
      for (const o of (orders ?? []) as Array<{ user_id: string; created_at: string }>) {
        if (!ordersByUser.has(o.user_id)) ordersByUser.set(o.user_id, new Date(o.created_at).getTime())
      }
    }

    // 6. Per-user processing.
    for (const [userId, cart] of byUser) {
      const user = userMap.get(userId)
      if (!user?.email) {
        // No confirmed identity — never email.
        await admin.database.from("cart_abandonments").delete().eq("user_id", userId)
        stats.cyclesStopped++
        continue
      }

      const firstOrderMs = ordersByUser.get(userId)
      if (firstOrderMs !== undefined && firstOrderMs >= cart.lastActivity) {
        // The user completed a checkout after this cart activity — stop.
        await admin.database.from("cart_abandonments").delete().eq("user_id", userId)
        stats.cyclesStopped++
        continue
      }

      let ab = abByUser.get(userId)
      const lastActivityIso = new Date(cart.lastActivity).toISOString()
      const cartSubtotal = cart.items.reduce((sum, it) => {
        const p = productMap.get(it.product_id)
        return sum + (p ? p.price * it.quantity : 0)
      }, 0)
      const snapshot = cart.items.map((it) => {
        const p = productMap.get(it.product_id)
        return {
          name: p?.name ?? it.product_id,
          image: p?.image ?? null,
          size: it.size,
          quantity: it.quantity,
          unit_price: p?.price ?? 0,
        }
      })

      if (!ab) {
        // Start a new abandonment cycle. Use ONE cycle_id for both the DB row
        // and the reminder idempotency key.
        const newCycle = crypto.randomUUID()
        const ins = await admin.database.from("cart_abandonments").insert({
          user_id: userId,
          cycle_id: newCycle,
          cart_snapshot: snapshot,
          cart_subtotal: cartSubtotal,
          last_activity_at: lastActivityIso,
          abandonment_started_at: lastActivityIso,
        })
        if (ins?.error) {
          stats.errors++
          continue
        }
        ab = {
          cycle_id: newCycle,
          last_activity_at: lastActivityIso,
          abandonment_started_at: lastActivityIso,
          reminder_1_sent_at: null,
          reminder_2_sent_at: null,
        }
        stats.cyclesStarted++
      } else {
        const abLastActivity = new Date(ab.last_activity_at).getTime()
        if (cart.lastActivity > abLastActivity) {
          // Cart changed — start a fresh cycle (cancels pending reminders).
          const newCycle = crypto.randomUUID()
          const upd = await admin.database
            .from("cart_abandonments")
            .update({
              cycle_id: newCycle,
              cart_snapshot: snapshot,
              cart_subtotal: cartSubtotal,
              last_activity_at: lastActivityIso,
              abandonment_started_at: lastActivityIso,
              reminder_1_sent_at: null,
              reminder_2_sent_at: null,
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", userId)
          if (upd?.error) {
            stats.errors++
            continue
          }
          ab = {
            cycle_id: newCycle,
            last_activity_at: lastActivityIso,
            abandonment_started_at: lastActivityIso,
            reminder_1_sent_at: null,
            reminder_2_sent_at: null,
          }
          stats.cyclesReset++
        }
      }

      // 7. Decide which reminder (if any) is due.
      const cycleStartMs = new Date(ab.abandonment_started_at).getTime()
      const elapsed = nowMs - cycleStartMs
      const reminderNumber: 1 | 2 | null =
        elapsed >= REMINDER_1_MS && !ab.reminder_1_sent_at
          ? 1
          : elapsed >= REMINDER_2_MS && ab.reminder_1_sent_at && !ab.reminder_2_sent_at
            ? 2
            : null
      if (!reminderNumber) continue

      const firstName = (user.name ?? "").trim().split(/\s+/)[0] || "there"
      const subject =
        reminderNumber === 1
          ? "You left something behind at VELOUR"
          : "Still thinking about your VELOUR pieces?"
      const html = reminderHtml({ firstName, items: snapshot, cartTotal: cartSubtotal, reminderNumber })

      // 8. Send (idempotent per cycle + reminder number; honest on failure).
      const refId = `${ab.cycle_id}:${reminderNumber}`
      const sent = await sendReminder(admin, {
        referenceId: refId,
        to: user.email,
        subject,
        html,
        onFailure: (message) => {
          stats.sendsFailed++
          if (/free plan|paid plan|upgrade to use this feature/i.test(message)) stats.sendBlockedByPlan++
        },
      })

      if (sent) {
        const col = reminderNumber === 1 ? "reminder_1_sent_at" : "reminder_2_sent_at"
        await admin.database
          .from("cart_abandonments")
          .update({ [col]: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq("user_id", userId)
        if (reminderNumber === 1) stats.reminder1Sent++
        else stats.reminder2Sent++
      }
    }

    return json({ ok: true, stats, now: now.toISOString() })
  } catch (err) {
    stats.errors++
    console.error("[abandoned-cart] processor error", String(err))
    return json({ ok: false, stats, error: String(err) }, 500)
  }
}

/**
 * Send one reminder with an audit row in email_logs. Unlike the one-shot
 * transactional emails (which never retry), reminder attempts may retry on a
 * later run when the previous attempt failed (e.g. plan limitation), so the
 * audit row is upserted rather than permanently reserving the key.
 * reminder_*_sent_at timestamps are the real idempotency guard.
 */
async function sendReminder(
  admin: ReturnType<typeof createAdminClient>,
  input: {
    referenceId: string
    to: string
    subject: string
    html: string
    onFailure: (message: string) => void
  },
): Promise<boolean> {
  const markLog = async (status: string, errorMessage?: string) => {
    try {
      await admin.database
        .from("email_logs")
        .update({ status, error_message: errorMessage ? errorMessage.slice(0, 2000) : null, ...(status === "sent" ? { sent_at: new Date().toISOString() } : {}) })
        .eq("email_type", "abandoned_cart_reminder")
        .eq("reference_id", input.referenceId)
    } catch (e) {
      console.error("[abandoned-cart] email_logs update failed", String(e))
    }
  }
  try {
    const upsert = await admin.database.from("email_logs").insert({
      email_type: "abandoned_cart_reminder",
      reference_id: input.referenceId,
      recipient: input.to,
      subject: input.subject,
      status: "queued",
    })
    if (upsert?.error && !isUniqueViolation(upsert.error)) {
      console.error("[abandoned-cart] email_logs insert failed", String(upsert.error.message ?? upsert.error))
      return false
    }
    const send = await admin.emails.send({
      to: input.to,
      subject: input.subject,
      html: input.html,
      from: "VELOUR",
    })
    if (send?.error) {
      const message = String(send.error.message ?? send.error.error ?? send.error)
      await markLog("failed", message)
      console.error(`[abandoned-cart] reminder ${input.referenceId} send failed: ${message}`)
      input.onFailure(message)
      return false
    }
    await markLog("sent")
    return true
  } catch (err) {
    console.error("[abandoned-cart] sendReminder threw", String(err))
    input.onFailure(String(err))
    return false
  }
}
