"use client"

// app/payment/[orderId]/page.tsx — Payment interstitial for a pending order.
//
// "Pay with PayPal" asks the server to create a PayPal order (server-side,
// amount taken from the database) and redirects the browser to PayPal's
// approval page. After approval, PayPal redirects back to /payment/return,
// where the server captures and verifies the payment.
//
// There is deliberately NO manual "I've Paid" path: an order is only marked
// paid after server-side verification of a successful PayPal capture.

import Link from "next/link"
import { useEffect, useState } from "react"
import { useParams, useSearchParams, useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth"
import { insforge } from "@/lib/insforge"
import { formatPrice } from "@/lib/format"
import { derivePaymentStatus } from "@/lib/payments"
import { startPayPalCheckoutAction } from "@/lib/payment-actions"

interface OrderRow {
  id: string
  total: string | number
  status: string
  payment_status?: string | null
  payment_method?: string | null
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function PaymentPage() {
  const params = useParams<{ orderId: string }>()
  const searchParams = useSearchParams()
  const router = useRouter()
  const orderId = typeof params.orderId === "string" ? params.orderId : ""
  const cancelled = searchParams.get("cancelled") === "1"
  const { user, loading: authLoading } = useAuth()

  const [order, setOrder] = useState<OrderRow | null>(null)
  const [loadingOrder, setLoadingOrder] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [startingCheckout, setStartingCheckout] = useState(false)
  const [checkoutError, setCheckoutError] = useState("")

  useEffect(() => {
    if (!user || !UUID_RE.test(orderId)) return
    let cancelledLoad = false
    // RLS (orders_select_own) makes this return an empty result for any order
    // that does not belong to the signed-in user — no data leaks either way.
    ;(async () => {
      try {
        const { data } = await insforge.database
          .from("orders")
          .select("id, total, status, payment_status, payment_method")
          .eq("id", orderId)
          .limit(1)
        if (cancelledLoad) return
        const row = (data as OrderRow[] | null)?.[0]
        if (row) setOrder(row)
        else setNotFound(true)
      } catch {
        if (!cancelledLoad) setNotFound(true)
      } finally {
        if (!cancelledLoad) setLoadingOrder(false)
      }
    })()
    return () => {
      cancelledLoad = true
    }
  }, [user, orderId])

  // Signed-out visitors must authenticate first.
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/login?next=/payment/${encodeURIComponent(orderId)}`)
    }
  }, [authLoading, user, orderId, router])

  async function handlePayWithPayPal() {
    if (startingCheckout) return
    setStartingCheckout(true)
    setCheckoutError("")
    try {
      const res = await startPayPalCheckoutAction(orderId)
      if (res.ok && res.approveUrl) {
        window.location.href = res.approveUrl
        return
      }
      if (res.ok && res.alreadyPaid) {
        router.push(`/payment/return?orderId=${encodeURIComponent(orderId)}`)
        return
      }
      setCheckoutError(res.error ?? "Could not start PayPal checkout. Please try again.")
    } catch {
      setCheckoutError("Could not start PayPal checkout. Please try again.")
    } finally {
      setStartingCheckout(false)
    }
  }

  if (authLoading || loadingOrder || !user) {
    return (
      <div className="page-pad">
        <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }} />
      </div>
    )
  }

  if (!UUID_RE.test(orderId)) {
    return <OrderNotFound />
  }

  if (notFound || !order) {
    return <OrderNotFound />
  }

  const shortId = order.id.slice(0, 8).toUpperCase()
  const total = Number(order.total)

  // Cancelled orders can never be paid.
  if (order.status === "cancelled") {
    return (
      <PaymentShell>
        <h1 className="listing-title" style={{ textAlign: "center", marginTop: 10 }}>
          PAYMENT
        </h1>
        <div style={{ textAlign: "center", padding: "24px 0" }}>
          <p className="serif" style={{ fontSize: 24 }}>
            This order was cancelled.
          </p>
          <p className="auth-success">Payment is no longer available for order #{shortId}.</p>
          <Link href="/women" className="btn btn--dark">
            <span>Continue Shopping</span>
          </Link>
        </div>
      </PaymentShell>
    )
  }

  // Already paid / confirmed / shipped / delivered — show current state.
  if (order.status !== "pending" || derivePaymentStatus(order) === "paid") {
    return (
      <PaymentShell>
        <h1 className="listing-title" style={{ textAlign: "center", marginTop: 10 }}>
          PAYMENT
        </h1>
        <div style={{ textAlign: "center", padding: "24px 0" }}>
          <p className="serif" style={{ fontSize: 24 }}>
            This order is already up to date.
          </p>
          <p className="auth-success">
            Order #{shortId} · {formatPrice(total)} ·{" "}
            {derivePaymentStatus(order).toUpperCase()} · {order.status.toUpperCase()}
          </p>
          <Link href="/profile" className="btn btn--dark">
            <span>View Order</span>
          </Link>
        </div>
      </PaymentShell>
    )
  }

  return (
    <PaymentShell>
      <h1 className="listing-title" style={{ textAlign: "center", marginTop: 10 }}>
        PAYMENT
      </h1>

      {cancelled && (
        <p className="demo-note" role="status" style={{ textAlign: "center", marginTop: 16 }}>
          Payment was cancelled. Your order is still pending — you can pay whenever you&rsquo;re ready.
        </p>
      )}

      <article className="summary" style={{ padding: "clamp(20px, 3vw, 28px)", marginTop: cancelled ? 20 : 32 }}>
        <p className="eyebrow" style={{ textAlign: "center" }}>Order #{shortId}</p>

        <div style={{ margin: "18px 0", fontSize: 13, lineHeight: 2 }}>
          <div className="summary-row">
            <span>Amount due</span>
            <span>{formatPrice(total)}</span>
          </div>
          <div className="summary-row">
            <span>Payment method</span>
            <span>PayPal</span>
          </div>
        </div>

        {checkoutError && (
          <p className="field-error" role="alert" style={{ marginBottom: 12, textAlign: "center" }}>
            {checkoutError}
          </p>
        )}

        <button
          type="button"
          className="btn btn--dark btn--full"
          onClick={handlePayWithPayPal}
          disabled={startingCheckout}
          aria-label={`Pay ${formatPrice(total)} with PayPal`}
        >
          <span>{startingCheckout ? "Connecting to PayPal…" : `Pay with PayPal — ${formatPrice(total)}`}</span>
        </button>

        <p className="summary__note" style={{ marginTop: 16 }}>
          You&rsquo;ll be taken to PayPal to approve the payment securely, then returned
          here automatically. Your order stays <strong>PENDING</strong> until your
          payment is confirmed by PayPal.
        </p>
      </article>
    </PaymentShell>
  )
}

function OrderNotFound() {
  return (
    <div className="page-pad">
      <div className="container">
        <div className="empty-state">
          <h3>ORDER NOT FOUND</h3>
          <p>We couldn&rsquo;t find this order, or you don&rsquo;t have access to it.</p>
          <Link href="/profile" className="btn btn--dark">
            <span>View Your Orders</span>
          </Link>
        </div>
      </div>
    </div>
  )
}

function PaymentShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)", maxWidth: 560 }}>
        {children}
      </div>
    </div>
  )
}
