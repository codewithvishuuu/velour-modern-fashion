"use client"

import { useState } from "react"
import { useToast } from "./Toast"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function ContactForm() {
  const [form, setForm] = useState({ name: "", email: "", message: "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [sent, setSent] = useState(false)
  const { toast } = useToast()

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!form.name.trim()) errs.name = "Name is required."
    if (!EMAIL_RE.test(form.email.trim())) errs.email = "Enter a valid email."
    if (form.message.trim().length < 10) errs.message = "Tell us a little more."
    setErrors(errs)
    if (Object.keys(errs).length > 0) return
    setSent(true)
    toast("Message sent — we'll be in touch")
  }

  return (
    <div className="summary" style={{ background: "var(--surface)" }}>
      <h3 style={{ marginBottom: 24 }}>Send a message</h3>
      {sent ? (
        <p style={{ fontSize: 16 }} role="status">
          Thank you — your message is with our client care team. We reply within one
          business day.
        </p>
      ) : (
        <form onSubmit={submit} noValidate>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <Field id="c-name" label="Name" error={errors.name}>
              <input
                id="c-name"
                autoComplete="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field id="c-email" label="Email" error={errors.email}>
              <input
                id="c-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field id="c-message" label="Message" error={errors.message}>
              <textarea
                id="c-message"
                rows={5}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                style={{
                  width: "100%",
                  border: "1px solid var(--border)",
                  background: "var(--white)",
                  padding: "12px 14px",
                  outline: "none",
                  resize: "vertical",
                }}
              />
            </Field>
            <button type="submit" className="btn btn--dark btn--full">
              <span>Send Message</span>
            </button>
          </div>
        </form>
      )}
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
      <label htmlFor={id}>{label}</label>
      {children}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
