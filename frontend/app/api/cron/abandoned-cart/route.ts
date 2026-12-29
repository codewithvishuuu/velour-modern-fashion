// app/api/cron/abandoned-cart/route.ts — abandoned-cart reminder processor.
//
// Runs on Vercel Cron (see vercel.json) or manually with the same secret:
//   GET/POST /api/cron/abandoned-cart
//   Authorization: Bearer <CRON_SECRET>
// Optional controlled clock for deterministic testing: ?now=<ISO date> or
// POST body { "now": "<ISO date>" }.
//
// SECURITY: requires CRON_SECRET (fail-closed when unset) and runs with the
// service-role client. Never exposes secrets or user data to the browser.
//
// Behavior (per authenticated user with a cart):
//   - A cart becomes "abandoned" after it has been inactive.
//   - Reminder #1 fires ~2h after the current cycle starts.
//   - Reminder #2 fires ~24h after the cycle starts (only if #1 was sent).
//   - Max 2 reminders per cycle; a cart change starts a new cycle.
//   - Cycles stop when the cart is emptied or an order is placed after the
//     last cart activity.
//   - Idempotent: reminder_*_sent_at gates each reminder, and email_logs is
//     keyed by (email_type, reference_id).
//   - Honest delivery: reminder timestamps are only set when the email
//     provider accepted the message.

import { timingSafeEqual } from "crypto"
import { NextResponse, type NextRequest } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase/admin"
import { deliverEmail } from "@/lib/emails/sender"
import { abandonedCartReminderEmail } from "@/lib/emails/templates"

const REMINDER_1_MS = 2 * 60 * 60 * 1000 // ~2 hours
const REMINDER_2_MS = 24 * 60 * 60 * 1000 // ~24 hours

function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const header = req.headers.get("authorization") ?? ""
  const expected = `Bearer ${secret}`
  const a = Buffer.from(header)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const e = err as { code?: string; message?: string }
  return e.code === "23505" || /duplicate|unique/i.test(e.message ?? "")
}

async function parseNowMs(req: NextRequest): Promise<number> {
  let raw: string | null = req.nextUrl.searchParams.get("now")
  if (!raw && req.method === "POST") {
    const body = await req.json().catch(() => null)
    if (body && typeof body.now === "string") raw = body.now
  }
  if (raw) {
    const parsed = new Date(raw)
    if (!Number.isNaN(parsed.getTime())) return parsed.getTime()
  }
  return Date.now()
}

async function sendReminder(input: {
  admin: ReturnType<typeof createSupabaseAdminClient>
  referenceId: string
  to: string
  subject: string
  html: string
}): Promise<{ sent: boolean; unavailable: boolean }> {
  const { admin } = input
  const insert = await admin.from("email_logs").insert({
    email_type: "abandoned_cart_reminder",
    reference_id: input.referenceId,
    recipient: input.to,
    subject: input.subject,
    status: "queued",
  })
  // A previous failed attempt may already have an audit row; retries update it.
  if (insert.error && !isUniqueViolation(insert.error)) {
    console.error("[abandoned-cart] email_logs insert failed", insert.error.message)
    return { sent: false, unavailable: false }
  }

  const result = await deliverEmail({
    to: input.to,
    subject: input.subject,
    html: input.html,
  })
  const status = result.sent ? "sent" : "failed"
  await admin
    .from("email_logs")
    .update({
      status,
      error_message: result.errorMessage ? result.errorMessage.slice(0, 2000) : null,
      ...(result.sent ? { sent_at: new Date().toISOString() } : {}),
    })
    .eq("email_type", "abandoned_cart_reminder")
    .eq("reference_id", input.referenceId)

  if (!result.sent) {
    console.error(
      `[abandoned-cart] reminder ${input.referenceId} send failed: ${result.errorMessage ?? "unknown"}`,
    )
  }
  return {
    sent: result.sent,
    unavailable: result.errorCode === "EMAIL_SERVICE_UNAVAILABLE",
  }
}

async function processReminders(nowMs: number) {
  const admin = createSupabaseAdminClient()
  const stats = {
    cartUsers: 0,
    cyclesStarted: 0,
    cyclesReset: 0,
    cyclesStopped: 0,
    reminder1Sent: 0,
    reminder2Sent: 0,
    sendsFailed: 0,
    emailsUnavailable: 0,
    errors: 0,
  }

  // 1. Current cart contents per user.
  const { data: cartRows, error: cartErr } = await admin.from("carts").select("*")
  if (cartErr) throw new Error(`cart query failed: ${cartErr.message}`)

  const byUser = new Map<
    string,
    { lastActivity: number; items: Array<{ product_id: string; size: string; quantity: number }> }
  >()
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
  const { data: abRows, error: abErr } = await admin
    .from("cart_abandonments")
    .select("*")
  if (abErr) throw new Error(`cart_abandonments query failed: ${abErr.message}`)
  const abByUser = new Map<
    string,
    {
      cycle_id: string
      last_activity_at: string
      abandonment_started_at: string
      reminder_1_sent_at: string | null
      reminder_2_sent_at: string | null
    }
  >()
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

  // 3. Users whose carts no longer exist (emptied) stop their cycle.
  for (const userId of abByUser.keys()) {
    if (!byUser.has(userId)) {
      await admin.from("cart_abandonments").delete().eq("user_id", userId)
      stats.cyclesStopped++
    }
  }

  if (byUser.size === 0) return { stats, now: new Date(nowMs).toISOString() }

  // 4. Product metadata.
  const productMap = new Map<string, { name: string; image?: string | null; price: number }>()
  if (productIds.size) {
    const { data: prods } = await admin
      .from("products")
      .select("id, name, images, price")
      .in("id", [...productIds])
    for (const p of (prods ?? []) as Array<{
      id: string
      name: string
      images: unknown
      price: number
    }>) {
      const imgs = (p.images ?? {}) as { primary?: string }
      productMap.set(p.id, { name: p.name, image: imgs.primary ?? null, price: Number(p.price) })
    }
  }

  // 5. Recipient identity via Supabase Auth admin API (server-only).
  const userMap = new Map<string, { email: string; name?: string }>()
  for (const userId of byUser.keys()) {
    const { data, error } = await admin.auth.admin.getUserById(userId)
    if (error || !data.user?.email) continue
    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>
    const rawName = meta.name ?? meta.full_name
    userMap.set(userId, {
      email: data.user.email,
      name: typeof rawName === "string" ? rawName : undefined,
    })
  }

  // 6. Orders created since a cart's last activity stop the cycle (checkout done).
  const ordersByUser = new Map<string, number>()
  const userIds = [...byUser.keys()]
  if (userIds.length) {
    const { data: orders } = await admin
      .from("orders")
      .select("user_id, created_at")
      .in("user_id", userIds)
      .order("created_at", { ascending: false })
    for (const o of (orders ?? []) as Array<{ user_id: string; created_at: string }>) {
      if (!ordersByUser.has(o.user_id)) {
        ordersByUser.set(o.user_id, new Date(o.created_at).getTime())
      }
    }
  }

  // 7. Per-user processing.
  for (const [userId, cart] of byUser) {
    const user = userMap.get(userId)
    if (!user?.email) {
      // No confirmed identity — never email.
      await admin.from("cart_abandonments").delete().eq("user_id", userId)
      stats.cyclesStopped++
      continue
    }

    const latestOrderMs = ordersByUser.get(userId)
    if (latestOrderMs !== undefined && latestOrderMs >= cart.lastActivity) {
      await admin.from("cart_abandonments").delete().eq("user_id", userId)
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
      const newCycle = crypto.randomUUID()
      const ins = await admin.from("cart_abandonments").insert({
        user_id: userId,
        cycle_id: newCycle,
        cart_snapshot: snapshot,
        cart_subtotal: cartSubtotal,
        last_activity_at: lastActivityIso,
        abandonment_started_at: lastActivityIso,
      })
      if (ins.error) {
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
    } else if (cart.lastActivity > new Date(ab.last_activity_at).getTime()) {
      // Cart changed — start a fresh cycle (cancels pending reminders).
      const newCycle = crypto.randomUUID()
      const upd = await admin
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
      if (upd.error) {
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

    // 8. Decide which reminder (if any) is due.
    const elapsed = nowMs - new Date(ab.abandonment_started_at).getTime()
    const reminderNumber: 1 | 2 | null =
      elapsed >= REMINDER_1_MS && !ab.reminder_1_sent_at
        ? 1
        : elapsed >= REMINDER_2_MS && ab.reminder_1_sent_at && !ab.reminder_2_sent_at
          ? 2
          : null
    if (!reminderNumber) continue

    const firstName = (user.name ?? "").trim().split(/\s+/)[0] || "there"
    const { subject, html } = abandonedCartReminderEmail({
      firstName,
      items: snapshot,
      cartTotal: cartSubtotal,
      reminderNumber,
    })

    // 9. Send (idempotent per cycle + reminder number; honest on failure).
    const result = await sendReminder({
      admin,
      referenceId: `${ab.cycle_id}:${reminderNumber}`,
      to: user.email,
      subject,
      html,
    })
    if (!result.sent) {
      stats.sendsFailed++
      if (result.unavailable) stats.emailsUnavailable++
      continue
    }

    const col = reminderNumber === 1 ? "reminder_1_sent_at" : "reminder_2_sent_at"
    const nowIso = new Date().toISOString()
    await admin
      .from("cart_abandonments")
      .update({ [col]: nowIso, updated_at: nowIso })
      .eq("user_id", userId)
    if (reminderNumber === 1) stats.reminder1Sent++
    else stats.reminder2Sent++
  }

  return { stats, now: new Date(nowMs).toISOString() }
}

async function handle(req: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 })
  }
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  try {
    const result = await processReminders(await parseNowMs(req))
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    console.error("[abandoned-cart] processor error", err instanceof Error ? err.message : String(err))
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "processor error" },
      { status: 500 },
    )
  }
}

export async function GET(req: NextRequest) {
  return handle(req)
}

export async function POST(req: NextRequest) {
  return handle(req)
}
