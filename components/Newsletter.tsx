"use client"

import { useState } from "react"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function Newsletter() {
  const [email, setEmail] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!EMAIL_RE.test(email.trim())) {
      setError("Please enter a valid email address.")
      return
    }
    setError(null)
    setDone(true)
  }

  return (
    <section className="section">
      <div className="container">
        <NewsletterInner
          email={email}
          setEmail={setEmail}
          error={error}
          done={done}
          submit={submit}
        />
      </div>
    </section>
  )
}

function NewsletterInner({
  email,
  setEmail,
  error,
  done,
  submit,
}: {
  email: string
  setEmail: (v: string) => void
  error: string | null
  done: boolean
  submit: (e: React.FormEvent) => void
}) {
  return (
    <div className="newsletter">
      {done ? (
        <div className="newsletter__success" role="status">
          <span className="eyebrow">Welcome to VELOUR</span>
          <p className="serif" style={{ fontSize: 24 }}>
            Thank you — you&rsquo;re on the list.
          </p>
          <p style={{ color: "var(--muted)", fontSize: 13.5 }}>
            Expect early access to new arrivals, editor edits and private sales.
          </p>
        </div>
      ) : (
        <>
          <span className="eyebrow">Newsletter</span>
          <h2 className="section-title" style={{ marginTop: 12 }}>
            STAY IN THE LOOP
          </h2>
          <p style={{ color: "var(--muted)", marginTop: 14 }}>
            New arrivals, styling notes and members-only offers — a considered email,
            never more than twice a month.
          </p>
          <form className="newsletter__form" onSubmit={submit} noValidate>
            <label htmlFor="newsletter-email" className="visually-hidden">
              Email address
            </label>
            <input
              id="newsletter-email"
              type="email"
              placeholder="Your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
            <button type="submit" className="newsletter__submit">
              Join
            </button>
          </form>
          {error && (
            <p className="newsletter__msg newsletter__msg--error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  )
}
