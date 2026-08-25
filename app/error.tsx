"use client"

import { useEffect } from "react"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div style={{ minHeight: "100svh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ textAlign: "center" }}>
        <p className="eyebrow">Something went wrong</p>
        <h1
          style={{
            fontFamily: "var(--font-serif)",
            fontWeight: 400,
            fontSize: "clamp(26px, 4vw, 40px)",
            margin: "14px 0 24px",
          }}
        >
          AN UNEXPECTED ERROR OCCURRED
        </h1>
        <button type="button" className="btn btn--dark" onClick={reset}>
          <span>Try Again</span>
        </button>
      </div>
    </div>
  )
}
