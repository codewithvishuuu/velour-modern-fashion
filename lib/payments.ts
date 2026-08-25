// lib/payments.ts — Payment state helpers.
//
// Payments are processed via the official PayPal Orders API (lib/paypal.ts,
// server-only). The previous PayPal.me manual-confirmation mechanism has been
// removed: an order is marked paid ONLY after a server-verified PayPal
// capture (see lib/payment-actions.ts).

/**
 * Derives the customer-facing payment state from the order row. Legacy orders
 * created before payment columns existed have no payment_status, so their old
 * status is used: paid / shipped / delivered all implied payment.
 */
export function derivePaymentStatus(order: {
  status: string
  payment_status?: string | null
}): "paid" | "unpaid" {
  if (order.payment_status) return order.payment_status === "paid" ? "paid" : "unpaid"
  return ["paid", "shipped", "delivered"].includes(order.status) ? "paid" : "unpaid"
}
