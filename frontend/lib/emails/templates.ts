// lib/emails/templates.ts — Reusable VELOUR transactional email templates.
//
// Pure functions that return { subject, html } for the three email flows:
// order confirmation, order cancellation, and abandoned-cart reminders.
// Templates are server-side only (never imported from client components).
//
// Design notes:
//  - Inline CSS only (email-client safe), mobile-first, max-width 600px.
//  - Lightweight: no external fonts, no tracking pixels, no JS.
//  - Product images are included ONLY when the URL is publicly accessible
//    (the Supabase product-images bucket is public-read). Private payment
//    receipt URLs are never embedded.

export interface OrderEmailItem {
  name: string
  image?: string | null
  size?: string
  quantity?: number
  unit_price?: number | string
  line_total?: number | string
}

export interface OrderEmailData {
  id: string
  status: string
  createdAt: string | Date
  items?: OrderEmailItem[]
  subtotal?: number | string
  shipping?: number | string
  total?: number | string
  contact?: { name?: string; email?: string }
  shipping_address?: {
    address?: string
    apartment?: string
    city?: string
    state?: string
    zip?: string
    country?: string
  } | null
  cancellation_reason?: string | null
  canceled_at?: string | null
  canceled_from_status?: string | null
}

export interface AbandonedCartItem {
  name: string
  image?: string | null
  size?: string
  quantity: number
  unit_price: number
}

/** Stable short order reference used in subjects and headings. */
export function shortOrderId(orderId: string): string {
  return orderId.replace(/-/g, "").slice(0, 8).toUpperCase()
}

function formatMoney(value: number | string | undefined): string {
  const n = Number(value ?? 0)
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n)
}

function formatDate(value: string | Date | undefined): string {
  if (!value) return ""
  const d = typeof value === "string" ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

// ---------------------------------------------------------------------------
// Shared shell
// ---------------------------------------------------------------------------


/** Public app origin used for links inside emails. */
function appBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")
}

interface BaseEmailOptions {
  /** Short title shown in the <title> and preheader. */
  preheader: string
  /** Inner body (already escaped where needed). */
  body: string
}

function baseLayout({ preheader, body }: BaseEmailOptions): string {
  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" content="" />
    <title>VELOUR — ${escapeHtml(preheader)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f1ec;word-spacing:normal;">
    <span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;font-size:0;line-height:0;">${escapeHtml(preheader)}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f1ec;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e4ddd3;border-radius:4px;overflow:hidden;">
            <!-- Header -->
            <tr>
              <td align="center" style="padding:32px 24px 8px;background-color:#16130f;">
                <div style="font-family:Georgia,'Times New Roman',serif;font-size:30px;letter-spacing:.32em;color:#ffffff;font-weight:400;">VELOUR</div>
                <div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:.24em;color:#c9bdaa;margin-top:8px;text-transform:uppercase;">Modern Fashion</div>
              </td>
            </tr>
            ${body}
            <!-- Footer -->
            <tr>
              <td align="center" style="padding:28px 24px;background-color:#16130f;">
                <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:.14em;color:#c9bdaa;line-height:1.8;">
                  VELOUR · Premium modern fashion<br/>
                  <a href="${appBase()}/women" style="color:#e4ddd3;text-decoration:none;">Shop Women</a>
                  &nbsp;·&nbsp;
                  <a href="${appBase()}/men" style="color:#e4ddd3;text-decoration:none;">Shop Men</a>
                  &nbsp;·&nbsp;
                  <a href="${appBase()}/profile" style="color:#e4ddd3;text-decoration:none;">Your Account</a>
                  <br/>
                  <span style="color:#8a8172;">You are receiving this because you recently used your VELOUR account.</span>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

function primaryButton(href: string, label: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
    <tr>
      <td align="center">
        <a href="${escapeHtml(href)}" style="display:inline-block;background-color:#16130f;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:.18em;text-transform:uppercase;text-decoration:none;padding:15px 36px;border-radius:2px;">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>`
}

function itemsTable(items: OrderEmailItem[]): string {
  if (!items || items.length === 0) return ""
  const rows = items
    .map((item) => {
      const qty = Number(item.quantity ?? 1)
      const line = formatMoney(item.line_total ?? (Number(item.unit_price ?? 0) * qty))
      const img = item.image
        ? `<td width="72" style="padding:10px 0 10px 24px;"><img src="${escapeHtml(item.image)}" alt="" width="48" height="60" style="width:48px;height:60px;object-fit:cover;border:1px solid #e4ddd3;border-radius:2px;display:block;" /></td>`
        : `<td width="24"></td>`
      return `<tr>
        ${img}
        <td style="padding:10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#16130f;vertical-align:top;">
          <div style="font-weight:600;">${escapeHtml(item.name)}</div>
          ${item.size ? `<div style="color:#8a8172;font-size:12px;margin-top:2px;">Size ${escapeHtml(item.size)}</div>` : ""}
          <div style="color:#8a8172;font-size:12px;margin-top:2px;">Qty ${qty}</div>
        </td>
        <td align="right" style="padding:10px 24px 10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#16130f;vertical-align:top;white-space:nowrap;">${line}</td>
      </tr>`
    })
    .join("")
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e4ddd3;border-bottom:1px solid #e4ddd3;margin:0 0 16px;">${rows}</table>`
}

function summaryRows(data: { subtotal?: number | string; shipping?: number | string; total?: number | string }): string {
  const shippingFree = Number(data.shipping ?? 0) === 0
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:280px;margin-left:auto;">
    <tr>
      <td style="padding:4px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#8a8172;">Subtotal</td>
      <td align="right" style="padding:4px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#16130f;">${formatMoney(data.subtotal)}</td>
    </tr>
    <tr>
      <td style="padding:4px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#8a8172;">Shipping</td>
      <td align="right" style="padding:4px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#16130f;">${shippingFree ? "Complimentary" : formatMoney(data.shipping)}</td>
    </tr>
    <tr>
      <td style="padding:8px;border-top:1px solid #e4ddd3;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:600;color:#16130f;">Total</td>
      <td align="right" style="padding:8px;border-top:1px solid #e4ddd3;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:600;color:#16130f;">${formatMoney(data.total)}</td>
    </tr>
  </table>`
}

function shippingAddressBlock(data: OrderEmailData): string {
  const a = data.shipping_address
  if (!a) return ""
  const lines = [a.address, a.apartment, a.city, a.state, a.zip, a.country]
    .filter((v): v is string => Boolean(v))
    .map(escapeHtml)
  if (lines.length === 0) return ""
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;">
    <tr>
      <td style="padding:12px 24px;background-color:#faf8f4;border:1px solid #e4ddd3;border-radius:3px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#16130f;line-height:1.7;">
        <div style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#8a8172;margin-bottom:4px;">Shipping to</div>
        ${lines.join("<br/>")}
      </td>
    </tr>
  </table>`
}

// ---------------------------------------------------------------------------
// Order confirmation
// ---------------------------------------------------------------------------

export function orderConfirmationEmail(order: OrderEmailData): { subject: string; html: string } {
  const shortId = shortOrderId(order.id)
  const customerName = order.contact?.name?.trim() || "there"
  const firstName = customerName.split(/\s+/)[0] ?? customerName
  const subject = `Your VELOUR Order #${shortId} is Confirmed`
  const body = `
    <tr>
      <td style="padding:28px 24px 8px;font-family:Arial,Helvetica,sans-serif;">
        <p style="margin:0 0 6px;font-size:13px;color:#8a8172;">Dear ${escapeHtml(firstName)},</p>
        <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:26px;color:#16130f;">Thank you — your order is confirmed.</h1>
        <p style="margin:0 0 4px;font-size:14px;color:#16130f;line-height:1.7;">We&rsquo;re preparing <strong>Order #${shortId}</strong> with care. Your current status is <strong>Pending</strong>, and your pieces are estimated to arrive in <strong>5–7 business days</strong> once verified.</p>
        <p style="margin:12px 0 0;font-size:13px;color:#8a8172;line-height:1.6;">Order date: ${formatDate(order.createdAt)}</p>
      </td>
    </tr>
    <tr><td style="padding:0 24px;">${itemsTable(order.items ?? [])}</td></tr>
    <tr><td style="padding:0 24px;">${summaryRows(order)}</td></tr>
    <tr><td style="padding:0 24px;">${shippingAddressBlock(order)}</td></tr>
    <tr><td style="padding:0 24px 8px;">${primaryButton(`${appBase()}/profile`, "View Your Order")}</td></tr>
    <tr>
      <td style="padding:0 24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#8a8172;line-height:1.7;">
        If you have any questions about your order, simply reply to this email and our team will be happy to help.
      </td>
    </tr>`
  return { subject, html: baseLayout({ preheader: subject, body }) }
}

// ---------------------------------------------------------------------------
// Order cancellation
// ---------------------------------------------------------------------------

export function orderCancellationEmail(order: OrderEmailData): { subject: string; html: string } {
  const shortId = shortOrderId(order.id)
  const customerName = order.contact?.name?.trim() || "there"
  const firstName = customerName.split(/\s+/)[0] ?? customerName
  const subject = `Your VELOUR Order #${shortId} Has Been Cancelled`
  const wasPaid = order.canceled_from_status === "paid"
  const refundNote = wasPaid
    ? `Your order has been cancelled. Refund processing will be handled according to the payment/refund process.`
    : `Your order was cancelled before payment.`
  const body = `
    <tr>
      <td style="padding:28px 24px 8px;font-family:Arial,Helvetica,sans-serif;">
        <p style="margin:0 0 6px;font-size:13px;color:#8a8172;">Dear ${escapeHtml(firstName)},</p>
        <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:26px;color:#16130f;">Your order has been cancelled.</h1>
        <p style="margin:0 0 4px;font-size:14px;color:#16130f;line-height:1.7;">We&rsquo;ve cancelled <strong>Order #${shortId}</strong> as requested.</p>
        <p style="margin:12px 0 0;font-size:13px;color:#8a8172;line-height:1.6;">
          Cancellation date: ${formatDate(order.canceled_at ?? order.createdAt)}<br/>
          Previous status: ${escapeHtml(order.canceled_from_status ?? order.status)}<br/>
          ${order.cancellation_reason ? `Reason: ${escapeHtml(order.cancellation_reason)}` : ""}
        </p>
        <p style="margin:12px 0 0;font-size:13px;color:#16130f;line-height:1.7;">${refundNote}</p>
      </td>
    </tr>
    <tr><td style="padding:0 24px;">${itemsTable(order.items ?? [])}</td></tr>
    <tr><td style="padding:0 24px;">${summaryRows(order)}</td></tr>
    <tr><td style="padding:0 24px 8px;">${primaryButton(`${appBase()}/profile`, "View Order History")}</td></tr>
    <tr>
      <td style="padding:0 24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#8a8172;line-height:1.7;">
        If you didn&rsquo;t request this cancellation, please contact us right away.
      </td>
    </tr>`
  return { subject, html: baseLayout({ preheader: subject, body }) }
}

// ---------------------------------------------------------------------------
// Abandoned cart reminder
// ---------------------------------------------------------------------------

export function abandonedCartReminderEmail(input: {
  firstName: string
  items: AbandonedCartItem[]
  cartTotal: number
  reminderNumber: 1 | 2
}): { subject: string; html: string } {
  const firstName = input.firstName.trim() || "there"
  const subject =
    input.reminderNumber === 1
      ? "You left something behind at VELOUR"
      : "Still thinking about your VELOUR pieces?"
  const heading =
    input.reminderNumber === 1
      ? "Your bag is waiting."
      : "A gentle reminder."
  const intro =
    input.reminderNumber === 1
      ? `You added pieces to your VELOUR bag but didn&rsquo;t complete your order. They&rsquo;re still reserved for you.`
      : `Your VELOUR bag is still holding the pieces you loved. We&rsquo;re here whenever you&rsquo;re ready.`
  const rows = input.items
    .map((item) => {
      const img = item.image
        ? `<td width="72" style="padding:10px 0 10px 24px;"><img src="${escapeHtml(item.image)}" alt="" width="48" height="60" style="width:48px;height:60px;object-fit:cover;border:1px solid #e4ddd3;border-radius:2px;display:block;" /></td>`
        : `<td width="24"></td>`
      return `<tr>
        ${img}
        <td style="padding:10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#16130f;vertical-align:top;">
          <div style="font-weight:600;">${escapeHtml(item.name)}</div>
          ${item.size ? `<div style="color:#8a8172;font-size:12px;">Size ${escapeHtml(item.size)}</div>` : ""}
          <div style="color:#8a8172;font-size:12px;">Qty ${item.quantity}</div>
        </td>
        <td align="right" style="padding:10px 24px 10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#16130f;vertical-align:top;white-space:nowrap;">${formatMoney(item.unit_price * item.quantity)}</td>
      </tr>`
    })
    .join("")
  const body = `
    <tr>
      <td style="padding:28px 24px 8px;font-family:Arial,Helvetica,sans-serif;">
        <p style="margin:0 0 6px;font-size:13px;color:#8a8172;">Dear ${escapeHtml(firstName)},</p>
        <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:26px;color:#16130f;">${heading}</h1>
        <p style="margin:0 0 4px;font-size:14px;color:#16130f;line-height:1.7;">${intro}</p>
        <p style="margin:12px 0 0;font-size:13px;color:#8a8172;line-height:1.6;">Free worldwide shipping on orders over $75.</p>
      </td>
    </tr>
    <tr><td style="padding:0 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e4ddd3;border-bottom:1px solid #e4ddd3;">${rows}</table></td></tr>
    <tr>
      <td style="padding:14px 24px;font-family:Arial,Helvetica,sans-serif;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="font-size:13px;color:#8a8172;">Bag total</td>
            <td align="right" style="font-size:14px;font-weight:600;color:#16130f;">${formatMoney(input.cartTotal)}</td>
          </tr>
        </table>
      </td>
    </tr>
    <tr><td style="padding:0 24px 8px;">${primaryButton(`${appBase()}/cart`, "Return to Your Bag")}</td></tr>
    <tr>
      <td style="padding:0 24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#8a8172;line-height:1.7;">
        No pressure — these reminders are just a courtesy. You can clear your bag anytime, and we&rsquo;ll stop writing.
      </td>
    </tr>`
  return { subject, html: baseLayout({ preheader: subject, body }) }
}
