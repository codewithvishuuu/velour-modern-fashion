"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth"
import { insforge } from "@/lib/insforge"
import { formatPrice } from "@/lib/format"
import { PRODUCTS } from "@/lib/catalogue"
import { sendCancellationEmailAction } from "@/lib/email-actions"
import { derivePaymentStatus } from "@/lib/payments"

interface OrderItem {
  product_id: string
  name: string
  image?: string | null
  size: string
  quantity: number
  unit_price?: number
  line_total?: number
  price?: number
}

interface Order {
  id: string
  items: OrderItem[]
  subtotal: number
  shipping: number
  total: string | number
  status: "pending" | "paid" | "confirmed" | "shipped" | "delivered" | "cancelled"
  payment_status?: string | null
  payment_method?: string | null
  created_at: string
  cancellation_reason?: string | null
  canceled_at?: string | null
  canceled_from_status?: string | null
  contact?: { name: string; email: string; phone: string }
  shipping_address?: {
    address: string
    apartment?: string
    city: string
    state: string
    zip: string
    country: string
  }
  payment_receipt_url?: string | null
}

// Payment-aware lifecycle: pending -> confirmed -> shipped -> delivered.
// Legacy rows with status 'paid' (pre-PayPal orders) render as 'confirmed'.
const STATUS_FLOW = ["pending", "confirmed", "shipped", "delivered"] as const

const CANCELABLE_STATUSES = new Set(["pending", "paid", "confirmed"])

function displayStatus(order: Order): string {
  return order.status === "paid" ? "confirmed" : order.status
}

const STATUS_DESCRIPTION: Record<string, string> = {
  pending: "We've received your order and are preparing it for confirmation.",
  paid: "Your payment has been confirmed and your order is being prepared.",
  confirmed: "Your payment has been confirmed and your order is being prepared.",
  shipped: "Your order is on its way.",
  delivered: "Your order has been delivered.",
  cancelled:
    "This order was cancelled. Refund handling will be available once payment refunds are integrated.",
}

const CANCELLATION_REASONS = [
  "Changed my mind",
  "Ordered by mistake",
  "Found a better price",
  "Delivery takes too long",
  "Other",
]

const ESTIMATE: Record<string, string> = {
  pending: "Estimated delivery: 5–7 business days",
  paid: "Estimated delivery: 4–6 business days",
  confirmed: "Estimated delivery: 4–6 business days",
  shipped: "Estimated delivery: 2–4 business days",
  delivered: "Delivered",
  cancelled: "This order was cancelled.",
}

function cancelledStatusText(order: Order): string {
  if (order.canceled_from_status === "paid" || order.canceled_from_status === "confirmed") {
    return "This order was cancelled. Refund handling will be available once payment refunds are integrated."
  }
  if (order.canceled_from_status === "pending") {
    return "This order was cancelled before it was paid."
  }
  return STATUS_DESCRIPTION.cancelled
}

function itemImage(item: OrderItem): string | null {
  if (item.image) return item.image
  const product = PRODUCTS.find((p) => p.id === item.product_id)
  return product?.images?.[0] ?? null
}

function itemName(item: OrderItem): string {
  return item.name
}

function itemUnitPrice(item: OrderItem): number {
  return item.unit_price ?? item.price ?? 0
}

function itemLineTotal(item: OrderItem): number {
  return item.line_total ?? (item.price ?? 0) * item.quantity
}

export default function ProfilePage() {
  const { user, loading, signOut, updateProfile } = useAuth()
  const router = useRouter()
  const [orders, setOrders] = useState<Order[]>([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState("")
  const signingOutRef = useRef(false)

  // Personal info edit
  const [editName, setEditName] = useState("")
  const [editPhone, setEditPhone] = useState("")
  const [editAddress, setEditAddress] = useState("")
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [saveSuccess, setSaveSuccess] = useState(false)

  // Expanded order details
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null)

  // Cancellation
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null)
  const [cancelReasonSel, setCancelReasonSel] = useState("")
  const [cancelReasonOther, setCancelReasonOther] = useState("")
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")

  // Unauthenticated visitors go to login.
  useEffect(() => {
    if (!loading && !user && !signingOutRef.current) router.replace("/login?next=/profile")
  }, [loading, user, router])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    insforge.database
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          setOrdersError("Could not load your orders. Please try again later.")
        } else {
          setOrders((data ?? []) as Order[])
        }
        setOrdersLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  // Close the cancel modal with Escape.
  useEffect(() => {
    if (!cancelTarget) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !cancelling) setCancelTarget(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [cancelTarget, cancelling])

  function startEditing() {
    if (user?.profile) {
      setEditName((user.profile as { name?: string }).name ?? "")
      setEditPhone((user.profile as { phone?: string }).phone ?? "")
      setEditAddress((user.profile as { address?: string }).address ?? "")
    }
    setEditing(true)
    setSaveSuccess(false)
    setSaveError("")
  }

  async function handleSignOut() {
    signingOutRef.current = true
    await signOut()
    router.push("/")
  }

  async function handleSaveProfile() {
    setSaving(true)
    setSaveError("")
    setSaveSuccess(false)
    try {
      await updateProfile({
        name: editName.trim(),
        phone: editPhone.trim(),
        address: editAddress.trim(),
      })
      setEditing(false)
      setSaveSuccess(true)
    } catch {
      setSaveError("Could not update your profile. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  async function handleCancelOrder() {
    if (!cancelTarget || !user || cancelling) return
    const reason =
      cancelReasonSel === "Other"
        ? `Other: ${cancelReasonOther.trim()}`
        : cancelReasonSel
    setCancelling(true)
    setCancelError("")
    try {
      const { error } = await insforge.database
        .from("orders")
        .update({
          status: "cancelled",
          cancellation_reason: reason.trim() || null,
        })
        .eq("id", cancelTarget.id)
        .eq("user_id", user.id)
      if (error) throw error instanceof Error ? error : new Error(String(error))
      setOrders((prev) =>
        prev.map((o) =>
          o.id === cancelTarget.id
            ? {
                ...o,
                status: "cancelled" as const,
                cancellation_reason: reason.trim() || null,
                canceled_at: new Date().toISOString(),
                canceled_from_status: cancelTarget.status,
              }
            : o,
        ),
      )
      setCancelTarget(null)
      setCancelReasonSel("")
      setCancelReasonOther("")

      // Cancellation committed. Trigger the cancellation email — best-effort
      // only. Idempotency (email_logs: order_cancellation/<orderId>) prevents
      // a refresh or a repeated cancel request from sending it twice.
      sendCancellationEmailAction(cancelTarget.id)
        .then((res) => {
          if (res && !res.ok) {
            console.error(
              `[velour] cancellation email for ${cancelTarget.id} not delivered:`,
              res.error ?? "unknown",
              res.code ?? "",
            )
          }
        })
        .catch((err) => {
          console.error("[velour] cancellation email trigger failed", err)
        })
    } catch {
      setCancelError("Could not cancel the order. Please try again.")
    } finally {
      setCancelling(false)
    }
  }

  if (loading || !user) {
    return (
      <div className="page-pad">
        <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }} />
      </div>
    )
  }

  const totalOrders = orders.length
  const activeOrders = orders.filter((o) => o.status !== "cancelled")
  const totalItems = activeOrders.reduce(
    (sum, o) => sum + (o.items ?? []).reduce((s, i) => s + i.quantity, 0),
    0,
  )
  const latestOrder = activeOrders[0] ?? orders[0]

  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
        <nav className="breadcrumb" aria-label="Breadcrumb" style={{ marginBottom: "var(--space-6)" }}>
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Profile</span>
        </nav>

        <h1 className="listing-title">My account</h1>

        {/* Account overview */}
        <div
          style={{
            marginTop: 24,
            display: "flex",
            flexWrap: "wrap",
            gap: "16px 24px",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <p className="cart-count-note" style={{ marginTop: 0, textTransform: "none", letterSpacing: "0.04em" }}>
              {user.email}
            </p>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 4 }}>
              {user.emailVerified ? (
                <span style={{ color: "var(--dark)", fontWeight: 500 }}>Verified</span>
              ) : (
                <span style={{ color: "var(--muted)" }}>Email not verified</span>
              )}
              {user.createdAt && (
                <>
                  <span aria-hidden="true" style={{ margin: "0 8px" }}>·</span>
                  Member since{" "}
                  {new Date(user.createdAt).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })}
                </>
              )}
            </p>
          </div>
          <button type="button" className="btn btn--outline" onClick={handleSignOut}>
            <span>Sign Out</span>
          </button>
        </div>

        {/* Account statistics */}
        {orders.length > 0 && (
          <div
            style={{
              display: "flex",
              gap: 24,
              flexWrap: "wrap",
              marginTop: 28,
              padding: "20px 0",
              borderTop: "1px solid var(--border)",
              borderBottom: "1px solid var(--border)",
            }}
          >
            <div>
              <p style={{ fontSize: "var(--text-xs)", letterSpacing: ".14em", textTransform: "uppercase", lineHeight: 1.2, color: "var(--muted)" }}>
                Total orders
              </p>
              <p style={{ fontSize: 20, fontWeight: 500, marginTop: 4 }}>{totalOrders}</p>
            </div>
            <div>
              <p style={{ fontSize: "var(--text-xs)", letterSpacing: ".14em", textTransform: "uppercase", lineHeight: 1.2, color: "var(--muted)" }}>
                Items purchased
              </p>
              <p style={{ fontSize: 20, fontWeight: 500, marginTop: 4 }}>{totalItems}</p>
            </div>
            {latestOrder && (
              <div>
                <p style={{ fontSize: "var(--text-xs)", letterSpacing: ".14em", textTransform: "uppercase", lineHeight: 1.2, color: "var(--muted)" }}>
                  Latest order
                </p>
                <p style={{ fontSize: 20, fontWeight: 500, marginTop: 4, textTransform: "capitalize" }}>
                  {latestOrder.status}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Personal information */}
        <section aria-labelledby="personal-h" style={{ marginTop: "clamp(36px, 5vw, 60px)" }}>
          <h2 id="personal-h" className="section-title" style={{ fontSize: "clamp(20px, 2.5vw, 28px)" }}>
            Personal information
          </h2>

          {saveSuccess && (
            <p style={{ fontSize: "var(--text-md)", color: "var(--dark)", marginTop: 12 }} aria-live="polite">
              Profile updated.
            </p>
          )}
          {saveError && (
            <p className="field-error" role="alert" style={{ marginTop: 12 }}>
              {saveError}
            </p>
          )}

          {editing ? (
            <div style={{ marginTop: 20, maxWidth: 480 }}>
              <div className="field">
                <label htmlFor="profile-name">Full name</label>
                <input
                  id="profile-name"
                  autoComplete="name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="profile-phone">Phone</label>
                <input
                  id="profile-phone"
                  type="tel"
                  autoComplete="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="profile-address">Default shipping address</label>
                <textarea
                  id="profile-address"
                  rows={3}
                  style={{
                    width: "100%",
                    border: "1px solid var(--border)",
                    background: "var(--white)",
                    padding: "12px 14px",
                    outline: "none",
                    resize: "vertical",
                    fontFamily: "inherit",
                    fontSize: "var(--text-md)",
                  }}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
                <button className="btn btn--dark" disabled={saving} onClick={handleSaveProfile}>
                  <span>{saving ? "Saving…" : "Save"}</span>
                </button>
                <button className="btn btn--outline" onClick={() => setEditing(false)}>
                  <span>Cancel</span>
                </button>
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 20, maxWidth: 480, fontSize: "var(--text-md)", lineHeight: 1.8 }}>
              <p>
                <strong>Name:</strong>{" "}
                {(user.profile as { name?: string })?.name || "—"}
              </p>
              <p>
                <strong>Phone:</strong>{" "}
                {(user.profile as { phone?: string })?.phone || "—"}
              </p>
              <p>
                <strong>Address:</strong>{" "}
                {(user.profile as { address?: string })?.address || "—"}
              </p>
              <button className="btn btn--outline" style={{ marginTop: 8 }} onClick={startEditing}>
                <span>Edit</span>
              </button>
            </div>
          )}
        </section>

        {/* Order history */}
        <section aria-labelledby="orders-h" style={{ marginTop: "clamp(40px, 6vw, 72px)" }}>
          <h2 id="orders-h" className="section-title" style={{ fontSize: "clamp(24px, 3vw, 34px)" }}>
            Order history
          </h2>

          {ordersError && (
            <p className="field-error" role="alert" style={{ marginTop: 16 }}>
              {ordersError}
            </p>
          )}

          {ordersLoading ? (
            <p style={{ color: "var(--muted)", fontSize: "var(--text-md)", marginTop: 20 }}>Loading…</p>
          ) : orders.length === 0 ? (
            <div className="empty-state">
              <h3>NO ORDERS YET</h3>
              <p>Your order history will appear here after your first purchase.</p>
              <Link href="/women" className="btn btn--dark">
                <span>Start Shopping</span>
              </Link>
            </div>
          ) : (
            <div style={{ marginTop: 32, display: "grid", gap: 28 }}>
              {orders.map((order) => {
                const itemCount = (order.items ?? []).reduce((sum, i) => sum + i.quantity, 0)
                const statusIndex = STATUS_FLOW.indexOf(
                  displayStatus(order) as (typeof STATUS_FLOW)[number],
                )
                const isPaid = derivePaymentStatus(order) === "paid"
                const isLegacyRow = !order.payment_method && !order.payment_status
                return (
                  <article key={order.id} className="summary" style={{ padding: "clamp(20px, 3vw, 28px)" }}>
                    {/* Order header */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 16,
                        flexWrap: "wrap",
                        alignItems: "baseline",
                      }}
                    >
                      <div>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: "var(--text-md)",
                            letterSpacing: ".06em",
                            textTransform: "uppercase",
                          }}
                        >
                          Order #{order.id.slice(0, 8).toUpperCase()}
                        </h3>
                        <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: "var(--text-sm)" }}>
                          {new Date(order.created_at).toLocaleDateString("en-US", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                          {" · "}
                          {itemCount} {itemCount === 1 ? "item" : "items"} ·{" "}
                          {formatPrice(Number(order.total))}
                        </p>
                        <p
                          aria-label={`Payment status: ${isPaid ? "paid" : "unpaid"}`}
                          style={{
                            margin: "8px 0 0",
                            fontSize: "var(--text-2xs)",
                            fontWeight: 700,
                            letterSpacing: ".18em",
                            textTransform: "uppercase",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 7,
                            color: isPaid ? "var(--muted)" : "#8a3b2e",
                          }}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: "50%",
                              flexShrink: 0,
                              background: isPaid ? "rgba(22,19,15,0.35)" : "#8a3b2e",
                            }}
                          />
                          Payment: {isPaid ? "Paid" : "Unpaid"}
                        </p>
                      </div>
                    </div>

                    {/* Order items */}
                    <ul style={{ listStyle: "none", padding: 0, margin: "18px 0 0" }}>
                      {(order.items ?? []).map((item, i) => {
                        const img = itemImage(item)
                        return (
                          <li
                            key={`${item.product_id}-${i}`}
                            style={{
                              display: "flex",
                              gap: 14,
                              alignItems: "center",
                              padding: "10px 0",
                              borderBottom: "1px solid var(--border)",
                              fontSize: "var(--text-md)",
                            }}
                          >
                            <span
                              style={{
                                position: "relative",
                                width: 52,
                                aspectRatio: "4 / 5",
                                background: "var(--surface)",
                                flexShrink: 0,
                              }}
                            >
                              {img && (
                                <Image
                                  src={img}
                                  alt=""
                                  fill
                                  sizes="52px"
                                  style={{ objectFit: "cover" }}
                                />
                              )}
                            </span>
                            <span style={{ flex: 1, minWidth: 0 }}>
                              <span style={{ fontWeight: 500 }}>{itemName(item)}</span>
                              <span style={{ display: "block", color: "var(--muted)", fontSize: "var(--text-sm)" }}>
                                Size {item.size} × {item.quantity}
                              </span>
                            </span>
                            <span style={{ textAlign: "right", flexShrink: 0 }}>
                              <span style={{ display: "block" }}>
                                {formatPrice(itemUnitPrice(item))}
                              </span>
                              <span style={{ display: "block", color: "var(--muted)", fontSize: "var(--text-sm)" }}>
                                {formatPrice(itemLineTotal(item))}
                              </span>
                            </span>
                          </li>
                        )
                      })}
                    </ul>

                    {/* Status tracker */}
                    <div style={{ marginTop: 20 }}>
                      {order.status === "cancelled" ? (
                        <>
                          <ol
                            aria-label="Order was cancelled"
                            style={{
                              listStyle: "none",
                              display: "flex",
                              gap: 18,
                              padding: 0,
                              margin: 0,
                              flexWrap: "wrap",
                              alignItems: "center",
                            }}
                          >
                            {STATUS_FLOW.map((status) => (
                              <li
                                key={status}
                                style={{
                                  fontSize: "var(--text-2xs)",
                                  fontWeight: 600,
                                  letterSpacing: ".16em",
                                  textTransform: "uppercase",
                                  color: "var(--muted)",
                                  textDecoration: "line-through",
                                  opacity: 0.55,
                                }}
                              >
                                {status}
                              </li>
                            ))}
                          </ol>
                          <p
                            role="status"
                            style={{
                              fontSize: "var(--text-2xs)",
                              fontWeight: 700,
                              letterSpacing: ".18em",
                              textTransform: "uppercase",
                              marginTop: 12,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 7,
                              color: "#8a3b2e",
                            }}
                          >
                            <span
                              aria-hidden="true"
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: "50%",
                                flexShrink: 0,
                                background: "#8a3b2e",
                              }}
                            />
                            Cancelled
                          </p>
                          <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 10 }}>
                            {cancelledStatusText(order)}
                          </p>
                          {order.cancellation_reason && (
                            <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 4 }}>
                              Cancellation reason: {order.cancellation_reason}
                            </p>
                          )}
                          {order.canceled_at && (
                            <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 4 }}>
                              Cancelled on{" "}
                              {new Date(order.canceled_at).toLocaleDateString("en-US", {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })}
                            </p>
                          )}
                        </>
                      ) : (
                        <>
                          <ol
                            aria-label={`Order status: ${displayStatus(order)}`}
                            style={{
                              listStyle: "none",
                              display: "flex",
                              gap: 18,
                              padding: 0,
                              margin: 0,
                              flexWrap: "wrap",
                              alignItems: "center",
                            }}
                          >
                            {STATUS_FLOW.map((status, i) => {
                              const reached = i <= statusIndex
                              const current = status === displayStatus(order)
                              return (
                                <li
                                  key={status}
                                  aria-current={current ? "step" : undefined}
                                  style={{
                                    fontSize: "var(--text-2xs)",
                                    fontWeight: current ? 700 : 600,
                                    letterSpacing: ".16em",
                                    textTransform: "uppercase",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 7,
                                    color: reached ? "var(--dark)" : "var(--muted)",
                                    opacity: reached ? 1 : 0.55,
                                  }}
                                >
                                  <span
                                    aria-hidden="true"
                                    style={{
                                      width: 6,
                                      height: 6,
                                      borderRadius: "50%",
                                      flexShrink: 0,
                                      background: current
                                        ? "var(--dark)"
                                        : reached
                                          ? "rgba(22,19,15,0.35)"
                                          : "transparent",
                                      border: reached ? "none" : "1px solid var(--border)",
                                    }}
                                  />
                                  {status}
                                </li>
                              )
                            })}
                          </ol>
                          <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 10 }}>
                            {STATUS_DESCRIPTION[displayStatus(order)] ?? ""}
                          </p>
                          <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", fontStyle: "italic" }}>
                            {ESTIMATE[displayStatus(order)] ?? ""}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Actions */}
                    <div
                      style={{
                        display: "flex",
                        gap: 16,
                        alignItems: "center",
                        flexWrap: "wrap",
                        marginTop: 16,
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn--dark"
                        style={{
                          fontSize: "var(--text-xs)",
                          padding: "9px 18px",
                          letterSpacing: ".14em",
                        }}
                        onClick={() => setExpandedOrder(expandedOrder === order.id ? null : order.id)}
                        aria-expanded={expandedOrder === order.id}
                      >
                        <span>{expandedOrder === order.id ? "Hide order details" : "View order details"}</span>
                      </button>
                      {!isPaid && order.status === "pending" && (
                        <Link
                          href={`/payment/${order.id}`}
                          className="btn btn--dark"
                          style={{
                            fontSize: "var(--text-xs)",
                            padding: "9px 18px",
                            letterSpacing: ".14em",
                          }}
                        >
                          <span>Pay Now</span>
                        </Link>
                      )}
                      {CANCELABLE_STATUSES.has(order.status) && (
                        <button
                          type="button"
                          className="text-link text-link--danger"
                          style={{
                            minHeight: 48,
                          }}
                          onClick={() => {
                            setCancelTarget(order)
                            setCancelReasonSel("")
                            setCancelReasonOther("")
                            setCancelError("")
                          }}
                        >
                          Cancel order
                        </button>
                      )}
                    </div>

                    {expandedOrder === order.id && (
                      <div
                        style={{
                          marginTop: 14,
                          padding: "16px 0 0",
                          borderTop: "1px solid var(--border)",
                          fontSize: "var(--text-md)",
                          lineHeight: 1.8,
                        }}
                      >
                        <p>
                          <strong>Customer:</strong>{" "}
                          {order.contact?.name ?? "—"}
                        </p>
                        <p>
                          <strong>Email:</strong>{" "}
                          {order.contact?.email ?? "—"}
                        </p>
                        <p>
                          <strong>Phone:</strong>{" "}
                          {order.contact?.phone ?? "—"}
                        </p>
                        <p>
                          <strong>Shipping address:</strong>{" "}
                          {order.shipping_address
                            ? [
                                order.shipping_address.address,
                                order.shipping_address.apartment,
                                order.shipping_address.city,
                                order.shipping_address.state,
                                order.shipping_address.zip,
                                order.shipping_address.country,
                              ]
                                .filter(Boolean)
                                .join(", ")
                            : "—"}
                        </p>
                        {/* Legacy bank-transfer orders only — PayPal orders
                            never had a receipt. */}
                        {isLegacyRow && (
                          <p>
                            <strong>Receipt:</strong>{" "}
                            {order.payment_receipt_url ? "Uploaded" : "Not uploaded"}
                          </p>
                        )}
                        <div style={{ marginTop: 8, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                          <div className="summary-row">
                            <span>Subtotal</span>
                            <span>{formatPrice(order.subtotal)}</span>
                          </div>
                          <div className="summary-row">
                            <span>Shipping</span>
                            <span className={order.shipping === 0 ? "free-tag" : undefined}>
                              {order.shipping === 0 ? "Complimentary" : formatPrice(order.shipping)}
                            </span>
                          </div>
                          <div className="summary-row summary-row--total">
                            <span>Total</span>
                            <span>{formatPrice(Number(order.total))}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>

        {/* Cancel confirmation modal */}
        {cancelTarget && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-modal-title"
            aria-describedby="cancel-modal-desc"
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 200,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 20,
              background: "rgba(22,19,15,0.5)",
            }}
            onClick={() => {
              if (!cancelling) setCancelTarget(null)
            }}
          >
            <div
              className="summary"
              style={{
                maxWidth: 460,
                width: "100%",
                padding: "clamp(24px, 4vw, 36px)",
                background: "var(--background)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="cancel-modal-title" style={{ fontSize: "clamp(20px, 2.5vw, 26px)" }}>
                Cancel this order?
              </h2>
              <p id="cancel-modal-desc" style={{ fontSize: "var(--text-md)", color: "var(--muted)", marginTop: 10 }}>
                Are you sure you want to cancel this order? This action cannot be undone.
              </p>

              {(cancelTarget.status === "paid" || derivePaymentStatus(cancelTarget) === "paid") && (
                <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 8 }}>
                  Your order has been paid. It will be marked cancelled, and refund handling
                  will be available once payment refunds are integrated.
                </p>
              )}

              {cancelError && (
                <p className="field-error" role="alert" style={{ marginTop: 12 }}>
                  {cancelError}
                </p>
              )}

              <div className="field" style={{ marginTop: 18 }}>
                <label htmlFor="cancel-reason">Reason (optional)</label>
                <select
                  id="cancel-reason"
                  value={cancelReasonSel}
                  onChange={(e) => setCancelReasonSel(e.target.value)}
                  disabled={cancelling}
                >
                  <option value="">Select a reason…</option>
                  {CANCELLATION_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
                {cancelReasonSel === "Other" && (
                  <input
                    id="cancel-reason-other"
                    type="text"
                    placeholder="Tell us why"
                    value={cancelReasonOther}
                    onChange={(e) => setCancelReasonOther(e.target.value)}
                    disabled={cancelling}
                    style={{ marginTop: 10 }}
                  />
                )}
              </div>

              <div style={{ display: "flex", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={cancelling}
                  onClick={() => setCancelTarget(null)}
                >
                  <span>Keep Order</span>
                </button>
                <button
                  type="button"
                  className="btn btn--dark"
                  disabled={cancelling}
                  onClick={handleCancelOrder}
                >
                  <span>{cancelling ? "Cancelling…" : "Cancel Order"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}