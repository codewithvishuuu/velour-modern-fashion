"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useCart } from "@/lib/store"
import { useAuth } from "@/lib/auth"
import { getProductsByIds } from "@/lib/api"
import { formatPrice } from "@/lib/format"
import { CheckIcon } from "@/components/Icons"
import { sendOrderConfirmationEmailAction } from "@/lib/email-actions"
import { createOrderAction } from "@/lib/order-actions"
import { shippingFor } from "@/lib/order-pricing"

interface FormState {
  name: string
  email: string
  phone: string
  address: string
  apartment: string
  city: string
  state: string
  zip: string
  country: string
}

const INITIAL: FormState = {
  name: "",
  email: "",
  phone: "",
  address: "",
  apartment: "",
  city: "",
  state: "",
  zip: "",
  country: "United States",
}

type Errors = Partial<Record<string, string>>

function validateContact(f: FormState): Errors {
  const errors: Errors = {}
  if (!f.name.trim()) errors.name = "Full name is required."
  if (!f.email.trim()) errors.email = "Email is required."
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim()))
    errors.email = "Enter a valid email address."
  if (!f.phone.trim()) errors.phone = "Phone is required."
  else if (!/^[+\d][\d\s().-]{6,}$/.test(f.phone.trim()))
    errors.phone = "Enter a valid phone number."
  if (!f.address.trim()) errors.address = "Street address is required."
  if (!f.city.trim()) errors.city = "City is required."
  if (!f.state.trim()) errors.state = "State / province is required."
  if (!f.zip.trim()) errors.zip = "ZIP / postal code is required."
  return errors
}

export default function CheckoutPage() {
  const { items, lines, clear, hydrated } = useCart()
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const [form, setForm] = useState<FormState>(INITIAL)
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)
  const [orderError, setOrderError] = useState("")
  const [orderId, setOrderId] = useState<string | null>(null)

  // Authoritative prices re-read from the backend at submit time.
  const [serverPrices, setServerPrices] = useState<Map<string, number>>(new Map())

  useEffect(() => {
    let cancelled = false
    const ids = [...new Set(items.map((i) => i.productId))]
    if (ids.length === 0) return
    getProductsByIds(ids)
      .then((products) => {
        if (cancelled) return
        setServerPrices(new Map(products.map((p) => [p.id, p.price])))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [items])

  // Unauthenticated visitors cannot place an order.
  useEffect(() => {
    if (!authLoading && !user && !orderId) {
      router.replace("/login?next=/checkout")
    }
  }, [authLoading, user, orderId, router])

  // Totals are derived from backend prices only — never browser-supplied ones.
  // Display metadata (name/image) comes from the cart lines.
  const pricedLines = useMemo(() => {
    return lines.flatMap((line) => {
      const price = serverPrices.get(line.productId)
      if (price === undefined) return []
      return [{ ...line, price, lineTotal: price * line.qty }]
    })
  }, [lines, serverPrices])

  const subtotalBackend = useMemo(
    () => pricedLines.reduce((sum, l) => sum + l.lineTotal, 0),
    [pricedLines],
  )
  const shipping = shippingFor(subtotalBackend)
  const total = subtotalBackend + shipping

  function set<K extends keyof FormState>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev))
  }

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault()
    if (submitting || !user) return
    const found = validateContact(form)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      const firstKey = Object.keys(found)[0]
      document.getElementById(`field-${firstKey}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      })
      return
    }
    if (pricedLines.length === 0) {
      setOrderError("Your bag could not be priced. Please refresh and try again.")
      return
    }

    setSubmitting(true)
    setOrderError("")
    try {
      // The order is created SERVER-SIDE: the server re-reads authoritative
      // product prices and recomputes subtotal/shipping/total itself. Only
      // item references and contact/shipping text are sent from the browser.
      const res = await createOrderAction({
        items: items.map((i) => ({ productId: i.productId, size: i.size, qty: i.qty })),
        contact: {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
        },
        shippingAddress: {
          address: form.address.trim(),
          apartment: form.apartment.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          zip: form.zip.trim(),
          country: form.country,
        },
      })
      if (!res.ok || !res.orderId) {
        throw new Error(res.error ?? "Order could not be created. Please try again.")
      }

      // Success — clear both local and server cart, then hand off to the
      // payment page. No second order is created there or on refresh.
      clear()
      setOrderId(res.orderId)
      router.replace(`/payment/${res.orderId}`)

      // The order is committed. Now trigger the confirmation email — strictly
      // best-effort: a failed email must never hide or roll back a successful
      // order. The idempotency key (email_logs: order_confirmation/<orderId>)
      // guarantees a refresh or retry cannot send it twice.
      sendOrderConfirmationEmailAction(res.orderId)
        .then((emailRes) => {
          if (emailRes && !emailRes.ok) {
            if (emailRes.code === "EMAIL_SERVICE_UNAVAILABLE") {
              // Known InsForge plan limitation — expected, non-blocking.
              // The order/payment flow is complete; email is best-effort only.
              console.info(
                `[velour] confirmation email for ${res.orderId} not sent: email service unavailable on current plan. Order is unaffected.`,
              )
            } else {
              console.error(
                `[velour] confirmation email for ${res.orderId} not delivered:`,
                emailRes.error ?? "unknown",
                emailRes.code ?? "",
              )
            }
          }
        })
        .catch((err) => {
          console.error("[velour] confirmation email trigger failed", err)
        })
    } catch (err) {
      // Cart intentionally kept intact so the customer can retry.
      setOrderError(
        err instanceof Error && err.message
          ? err.message
          : "Something went wrong placing your order. Please try again.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (!authLoading && !user && !orderId) {
    return (
      <div className="page-pad">
        <div className="container">
          <div className="empty-state">
            <h3>SIGN IN TO CHECKOUT</h3>
            <p>Sign in to your VELOUR account to complete your order.</p>
            <Link href="/login?next=/checkout" className="btn btn--dark">
              <span>Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (hydrated && items.length === 0 && !orderId) {
    return (
      <div className="page-pad">
        <div className="container">
          <div className="empty-state">
            <h3>YOUR BAG IS EMPTY</h3>
            <p>Add something beautiful before checking out.</p>
            <Link href="/women" className="btn btn--dark">
              <span>Continue Shopping</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (orderId) {
    // Order committed — handing off to the payment page.
    return (
      <div className="page-pad">
        <div className="container">
          <div className="order-confirm">
            <span className="order-confirm__check">
              <CheckIcon size={26} />
            </span>
            <h1>ORDER PLACED</h1>
            <p className="order-confirm__num">Order #{orderId.slice(0, 8).toUpperCase()}</p>
            <p>Taking you to payment…</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link href="/cart">Bag</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Checkout</span>
        </nav>
        <h1 className="cart-title">CHECKOUT</h1>

        {orderError && (
          <p className="field-error" role="alert" style={{ marginTop: 16 }}>
            {orderError}
          </p>
        )}

        <form onSubmit={placeOrder} noValidate>
          <div className="checkout-layout" style={{ marginTop: 40 }}>
            <div>
              {/* Contact */}
              <section className="checkout-section" aria-labelledby="contact-h">
                <h2 id="contact-h">Contact</h2>
                <p>We&rsquo;ll send your confirmation here</p>
                <div className="form-grid form-grid--2">
                  <Field id="name" label="Full Name" error={errors.name}>
                    <input
                      id="field-name"
                      type="text"
                      autoComplete="name"
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                    />
                  </Field>
                  <Field id="email" label="Email" error={errors.email}>
                    <input
                      id="field-email"
                      type="email"
                      autoComplete="email"
                      value={form.email}
                      onChange={(e) => set("email", e.target.value)}
                    />
                  </Field>
                  <Field id="phone" label="Phone" error={errors.phone}>
                    <input
                      id="field-phone"
                      type="tel"
                      autoComplete="tel"
                      value={form.phone}
                      onChange={(e) => set("phone", e.target.value)}
                    />
                  </Field>
                </div>
              </section>

              {/* Shipping */}
              <section className="checkout-section" aria-labelledby="shipping-h">
                <h2 id="shipping-h">Shipping</h2>
                <p>Where should we send it?</p>
                <div className="form-grid">
                  <Field id="address" label="Street Address" error={errors.address}>
                    <input
                      id="field-address"
                      type="text"
                      autoComplete="address-line1"
                      value={form.address}
                      onChange={(e) => set("address", e.target.value)}
                    />
                  </Field>
                  <Field id="apartment" label="Apartment / Suite (optional)">
                    <input
                      id="field-apartment"
                      type="text"
                      autoComplete="address-line2"
                      value={form.apartment}
                      onChange={(e) => set("apartment", e.target.value)}
                    />
                  </Field>
                  <div className="form-grid--2" style={{ display: "grid" }}>
                    <Field id="city" label="City" error={errors.city}>
                      <input
                        id="field-city"
                        type="text"
                        autoComplete="address-level2"
                        value={form.city}
                        onChange={(e) => set("city", e.target.value)}
                      />
                    </Field>
                    <Field id="state" label="State / Province" error={errors.state}>
                      <input
                        id="field-state"
                        type="text"
                        autoComplete="address-level1"
                        value={form.state}
                        onChange={(e) => set("state", e.target.value)}
                      />
                    </Field>
                    <Field id="zip" label="ZIP / Postal Code" error={errors.zip}>
                      <input
                        id="field-zip"
                        type="text"
                        autoComplete="postal-code"
                        value={form.zip}
                        onChange={(e) => set("zip", e.target.value)}
                      />
                    </Field>
                    <Field id="country" label="Country">
                      <select
                        id="field-country"
                        autoComplete="country-name"
                        value={form.country}
                        onChange={(e) => set("country", e.target.value)}
                      >
                        {[
                          "United States",
                          "United Kingdom",
                          "Canada",
                          "Australia",
                          "Germany",
                          "France",
                          "India",
                          "Japan",
                        ].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
              </section>

              {/* Payment — PayPal */}
              <section className="checkout-section" aria-labelledby="payment-h">
                <h2 id="payment-h">Payment</h2>
                <p>Pay securely with PayPal after placing your order</p>
                <p className="demo-note">
                  After you place the order, you&rsquo;ll be taken to a payment page
                  to complete payment via PayPal. Your order is prepared once
                  your payment is confirmed.
                </p>
              </section>
            </div>

            {/* Order summary */}
            <aside className="summary" aria-label="Order summary">
              <h3>Order Summary</h3>
              {pricedLines.map((line) => (
                <div
                  key={`${line.productId}-${line.size}`}
                  style={{
                    display: "flex",
                    gap: 14,
                    alignItems: "center",
                    padding: "10px 0",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  <span
                    style={{ position: "relative", width: 56, aspectRatio: "4 / 5", flexShrink: 0 }}
                  >
                    <Image
                      src={line.product.images[0]}
                      alt=""
                      fill
                      sizes="56px"
                      style={{ objectFit: "cover" }}
                    />
                  </span>
                  <span style={{ flex: 1, fontSize: 13 }}>
                    <span style={{ fontWeight: 500 }}>{line.product.name}</span>
                    <span style={{ display: "block", color: "var(--muted)", fontSize: 12 }}>
                      Size {line.size} × {line.qty}
                    </span>
                  </span>
                  <span style={{ fontSize: 13 }}>{formatPrice(line.lineTotal)}</span>
                </div>
              ))}
              <div style={{ marginTop: 16 }}>
                <div className="summary-row">
                  <span>Subtotal</span>
                  <span>{formatPrice(subtotalBackend)}</span>
                </div>
                <div className="summary-row">
                  <span>Shipping</span>
                  <span className={shipping === 0 ? "free-tag" : undefined}>
                    {shipping === 0 ? "Complimentary" : formatPrice(shipping)}
                  </span>
                </div>
                <div className="summary-row summary-row--total">
                  <span>Total</span>
                  <span>{formatPrice(total)}</span>
                </div>
              </div>
              <button type="submit" className="btn btn--dark btn--full" disabled={submitting}>
                <span>{submitting ? "Placing order…" : "Place Order"}</span>
              </button>
              <p className="summary__note">
                By placing this order you agree to our{" "}
                <Link href="/privacy" className="link-line">
                  privacy policy
                </Link>
                .
              </p>
            </aside>
          </div>
        </form>
      </div>
    </div>
  )
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className={`field${error ? " field--error" : ""}`}>
      <label htmlFor={`field-${id}`}>{label}</label>
      {children}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
