// lib/order-pricing.ts — Single source of truth for order pricing rules.
//
// Used BOTH by client UI (cart/checkout display) and by the trusted
// server-side order creation path (lib/order-actions.ts). The server always
// recomputes subtotal/shipping/total from authoritative database product
// prices using exactly these rules; any client-supplied money values are
// ignored.

export const FREE_SHIPPING_THRESHOLD = 75
export const FLAT_SHIPPING_RATE = 8

/** Free shipping at/above the threshold or on an empty bag; flat rate otherwise. */
export function shippingFor(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0
    ? 0
    : FLAT_SHIPPING_RATE
}
