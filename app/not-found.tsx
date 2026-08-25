import Link from "next/link"

export default function NotFound() {
  return (
    <div className="page-pad">
      <div className="container">
        <div className="empty-state" style={{ padding: "clamp(80px, 14vh, 160px) 0" }}>
          <span className="eyebrow">Error 404</span>
          <h1
            style={{
              fontFamily: "var(--font-serif)",
              fontWeight: 400,
              fontSize: "clamp(30px, 5vw, 52px)",
              lineHeight: 1.1,
              margin: "16px auto 18px",
              maxWidth: "18ch",
            }}
          >
            THE PAGE YOU&rsquo;RE LOOKING FOR HAS MOVED.
          </h1>
          <p style={{ color: "var(--muted)", marginBottom: 32 }}>
            The link may be broken, or the piece may have found a new home.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/" className="btn btn--dark">
              <span>Return Home</span>
            </Link>
            <Link href="/women" className="btn btn--outline">
              <span>Shop New Arrivals</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
