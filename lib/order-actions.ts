"use server"

// lib/order-actions.ts — Trusted SERVER-SIDE order creation.
//
// SECURITY: the browser previously inserted orders directly (anon key) and
// could therefore choose subtotal/total. Now the ONLY client inputs are item
// references (productId + size + qty) and contact/shipping text. The server:
//   1. authenticates the caller,
//   2. re-reads authoritative product prices from the database,
//   3. recomputes every line_total / subtotal / shipping / total itself,
//   4. inserts the pending/unpaid order via the admin key with the
//      server-authenticated user_id.
//
// Combined with the dropped `orders_insert_own` RLS policy
// (migrations/20260824230000), no authenticated client can insert an order
// row directly, so forged totals are impossible at the API surface AND are
// ignored by construction on the trusted path.

import { createAdminClient } from "@insforge/sdk"
import { createInsForgeServerClient } from "./insforge/server"
import { shippingFor } from "./order-pricing"

// Product ids in this catalogue are URL slugs (e.g. "silk-slip-dress").
const PRODUCT_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_RE = /^[+\d][\d\s().-]{6,}$/

const MAX_LINES = 50
const MAX_QTY_PER_LINE = 10
const MAX_TEXT = 200

function cleanText(value: unknown, max = MAX_TEXT): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

interface ItemInput {
  productId?: unknown
  size?: unknown
  qty?: unknown
}

interface ContactInput {
  name?: unknown
  email?: unknown
  phone?: unknown
}

interface AddressInput {
  address?: unknown
  apartment?: unknown
  city?: unknown
  state?: unknown
  zip?: unknown
  country?: unknown
}

export interface CreateOrderResult {
  ok: boolean
  orderId?: string
  error?: string
}

export async function createOrderAction(input: {
  items?: ItemInput[]
  contact?: ContactInput
  shippingAddress?: AddressInput
}): Promise<CreateOrderResult> {
  // 1. Authenticate. The order always belongs to the SERVER-verified user,
  //    never to a client-supplied user_id.
  const client = await createInsForgeServerClient()
  const { data: authData } = await client.auth.getCurrentUser()
  const uid = authData?.user?.id
  if (!uid) return { ok: false, error: "Please sign in to continue." }

  // 2. Validate item REFERENCES only (no money values are accepted).
  const rawItems = Array.isArray(input.items) ? input.items.slice(0, MAX_LINES) : []
  if (rawItems.length === 0) {
    return { ok: false, error: "Your bag is empty." }
  }
  interface WantedLine {
    productId: string
    size: string
    qty: number
  }
  const wanted = new Map<string, WantedLine>()
  for (const raw of rawItems) {
    const productId = typeof raw?.productId === "string" ? raw.productId : ""
    if (!PRODUCT_ID_RE.test(productId)) {
      return { ok: false, error: "Your bag contains an invalid product." }
    }
    const size = cleanText(raw?.size, 16)
    const qty = Number(raw?.qty)
    if (!size || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_LINE) {
      return { ok: false, error: "Your bag contains an invalid quantity or size." }
    }
    const key = `${productId}::${size}`
    const existing = wanted.get(key)
    if (existing) existing.qty += qty
    else wanted.set(key, { productId, size, qty })
  }

  // Contact / shipping address validation mirroring the checkout UI rules.
  const name = cleanText(input.contact?.name, 120)
  const email = cleanText(input.contact?.email, 200)
  const phone = cleanText(input.contact?.phone, 40)
  const address = cleanText(input.shippingAddress?.address, 200)
  const apartment = cleanText(input.shippingAddress?.apartment, 100)
  const city = cleanText(input.shippingAddress?.city, 100)
  const state = cleanText(input.shippingAddress?.state, 100)
  const zip = cleanText(input.shippingAddress?.zip, 20)
  const country = cleanText(input.shippingAddress?.country, 100)
  if (!name || !EMAIL_RE.test(email) || !PHONE_RE.test(phone)) {
    return { ok: false, error: "Please provide a valid name, email and phone." }
  }
  if (!address || !city || !state || !zip || !country) {
    return { ok: false, error: "Please complete your shipping address." }
  }

  // 3. Fetch authoritative prices from the database (admin read).
  const admin = createAdminClient({
    baseUrl: process.env.NEXT_PUBLIC_INSFORGE_BASE_URL,
    apiKey: process.env.INSFORGE_API_KEY ?? "",
  })
  const { data: products, error: productsError } = await admin.database
    .from("products")
    .select("id, name, price, images")
    .in("id", [...new Set([...wanted.values()].map((w) => w.productId))])
  if (productsError || !Array.isArray(products)) {
    console.error("[velour] order pricing fetch failed", productsError?.message ?? "")
    return { ok: false, error: "Your bag could not be priced. Please refresh and try again." }
  }
  const priceMap = new Map(
    (products as Array<{ id: string; name: string; price: string | number; images: { primary?: string } | null }>).map(
      (p) => [p.id, p],
    ),
  )

  // 4. Recompute ALL money values server-side. Client-supplied totals are not
  //    part of the input contract and could never reach this point.
  const snapshotItems = [...wanted.values()].flatMap((line) => {
    const product = priceMap.get(line.productId)
    if (!product) return []
    const unitPrice = Number(product.price)
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return []
    return [
      {
        product_id: product.id,
        name: String(product.name ?? ""),
        image: product.images?.primary ?? null,
        size: line.size,
        quantity: line.qty,
        unit_price: unitPrice,
        line_total: unitPrice * line.qty,
      },
    ]
  })
  if (snapshotItems.length === 0) {
    return { ok: false, error: "Some items in your bag are no longer available. Please refresh and try again." }
  }
  const subtotal = snapshotItems.reduce((sum, i) => sum + i.unit_price * i.quantity, 0)
  const shipping = shippingFor(subtotal)

  // 5. Insert the pending/unpaid order via the admin key. Direct client
  //    inserts are blocked by RLS (orders_insert_own was dropped); the
  //    user_id here is the server-authenticated caller, never client input.
  const { data: inserted, error: insertError } = await admin.database
    .from("orders")
    .insert({
      user_id: uid,
      items: snapshotItems,
      subtotal,
      shipping,
      total: subtotal + shipping,
      status: "pending",
      payment_status: "unpaid",
      payment_method: "paypal",
      contact: { name, email, phone },
      shipping_address: { address, apartment, city, state, zip, country },
    })
    .select("id")
  if (insertError) {
    console.error("[velour] order creation failed", insertError.message ?? "")
    return { ok: false, error: "Order could not be created. Please try again." }
  }
  const created = Array.isArray(inserted) ? inserted[0] : inserted
  const orderId = created?.id
  if (!orderId) {
    return { ok: false, error: "Order could not be created. Please try again." }
  }
  return { ok: true, orderId: String(orderId) }
}
