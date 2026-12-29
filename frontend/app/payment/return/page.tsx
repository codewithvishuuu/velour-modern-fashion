"use client"

// app/payment/return/page.tsx — PayPal post-approval landing page.
//
// PayPal redirects here after the customer approves (or cancels) the payment.
// This page NEVER trusts that visit as proof of payment: it asks the server
// to CAPTURE the approved PayPal order and verify the result. Only a verified
// successful capture moves the VELOUR order to paid/confirmed.
//
// Idempotent: refreshing this page re-reads state and never duplicates
// orders or captures.

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { useAuth } from "@/lib/auth"
import { capturePayPalPaymentAction } from "@/lib/payment-actions"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Phase = "checking" | "success" | "error"

function PaymentReturnInner() {
  const searchParams = useSearchParams()
  const orderId = searchParams.get("orderId") ?? ""
  const validId = UUID_RE.test(orderId)

  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>("checking")
  const [error, setError] = useState("")
  const [retryable, setRetryable] = useState(false)
  const ranRef = useRef(false)

  // Signed-out visitors must authenticate first, then return here to resume
  // the capture (the PayPal order stays APPROVED and capturable).
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(
        `/login?next=${encodeURIComponent(`/payment/return?orderId=${orderId}`)}`,
      )
    }
  }, [authLoading, user, orderId, router])

  const runCapture = async () => {
    setPhase("checking")
    setError("")
    try {
      const res = await capturePayPalPaymentAction(orderId)
      if (res.ok) {
        setPhase("success")
      } else {
        setError(res.error)
        setRetryable(Boolean(res.retryable))
        setPhase("error")
      }
    } catch {
      setError("Payment could not be verified. Please try again.")
      setRetryable(true)
      setPhase("error")
    }
  }

  useEffect(() => {
    if (!validId || !user || ranRef.current) return
    ranRef.current = true
    runCapture()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validId, user, orderId])

  if (!validId) {
    return (
      <ReturnShell>
        <p className="serif" style={{ fontSize: 24 }}>Invalid payment link.</p>
        <p className="auth-success">This payment link is not valid.</p>
        <Link href="/profile" className="btn btn--dark">
          <span>View Your Orders</span>
        </Link>
      </ReturnShell>
    )
  }

  if (authLoading || !user || phase === "checking") {
    return (
      <ReturnShell>
        <p className="auth-success" role="status">
          Checking your PayPal payment…
        </p>
      </ReturnShell>
    )
  }

  if (phase === "success") {
    return (
      <ReturnShell>
        <span
          style={{
            width: 56,
            height: 56,
            border: "1px solid var(--foreground)",
            borderRadius: "50%",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 20,
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M4 12l5 5L20 6" />
          </svg>
        </span>
        <h1 className="listing-title" style={{ textAlign: "center", marginTop: 10 }}>
          PAYMENT CONFIRMED
        </h1>
        <p className="auth-success">
          Your payment was confirmed by PayPal.
          <br />
          Order #{orderId.slice(0, 8).toUpperCase()} is now being prepared.
        </p>
        <dl
          aria-label="Order summary"
          style={{ maxWidth: 320, margin: "18px auto", textAlign: "left", fontSize: 13 }}
        >
          <div className="summary-row">
            <dt>Order</dt>
            <dd>#{orderId.slice(0, 8).toUpperCase()}</dd>
          </div>
          <div className="summary-row">
            <dt>Payment method</dt>
            <dd>PayPal</dd>
          </div>
          <div className="summary-row">
            <dt>Payment status</dt>
            <dd>PAID</dd>
          </div>
          <div className="summary-row">
            <dt>Order status</dt>
            <dd>CONFIRMED</dd>
          </div>
        </dl>
        <Link href="/profile" className="btn btn--dark">
          <span>View Order</span>
        </Link>
      </ReturnShell>
    )
  }

  return (
    <ReturnShell>
      <p className="serif" style={{ fontSize: 24 }}>Payment not completed.</p>
      <p className="field-error" role="alert" style={{ marginTop: 12 }}>
        {error}
      </p>
      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
        {retryable && (
          <Link href={`/payment/${orderId}`} className="btn btn--outline">
            <span>Try Again</span>
          </Link>
        )}
        <Link href="/profile" className="btn btn--dark">
          <span>View Order</span>
        </Link>
      </div>
    </ReturnShell>
  )
}

function ReturnShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)", maxWidth: 560 }}>
        <div style={{ textAlign: "center", padding: "24px 0", animation: "fade-up .4s var(--ease-lux)" }}>
          {children}
        </div>
      </div>
    </div>
  )
}

export default function PaymentReturnPage() {
  return (
    <Suspense fallback={null}>
      <PaymentReturnInner />
    </Suspense>
  )
}
