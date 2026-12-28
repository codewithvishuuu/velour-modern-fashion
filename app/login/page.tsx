"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { useAuth } from "@/lib/auth"
import { EyeIcon, EyeOffIcon, GoogleIcon } from "@/components/Icons"
import {
  signUpAction,
  signInAction,
  initiateGoogleOAuthAction,
  verifyEmailAction,
  resendVerificationEmailAction,
  sendResetPasswordEmailAction,
  exchangeResetPasswordTokenAction,
  resetPasswordAction,
} from "@/lib/auth-actions"

type Mode = "signin" | "create"
type View = "auth" | "verify" | "reset"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const RESEND_COOLDOWN_S = 60

interface AuthErrorLike {
  message?: string
  error?: string
  statusCode?: number
}

function isVerificationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const e = err as AuthErrorLike
  const code = (e.error ?? "").toLowerCase()
  return (
    code === "email_not_confirmed" ||
    /not.?confirmed|verif/i.test(e.error || "") ||
    /not.?confirmed|verif/i.test(e.message || "")
  )
}

// Maps Supabase Auth error codes to safe, user-facing messages. Never
// surfaces raw backend details to the user.
function authErrorDisplay(err: unknown, fallback: string): string {
  if (!err || typeof err !== "object") return fallback
  const e = err as AuthErrorLike
  const code = (e.error ?? "").toLowerCase()
  if (isVerificationError(err)) {
    return "Please verify your email before signing in. Check your inbox for a verification code."
  }
  switch (code) {
    case "invalid_credentials":
    case "invalid_grant":
      return "Invalid email or password."
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Try signing in instead."
    case "user_not_found":
      return "No account was found for that email."
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
    case "rate_limit":
      return "Too many attempts. Please wait a moment and try again."
    case "otp_expired":
    case "otp_disabled":
    case "token_has_expired":
    case "invalid_token":
    case "bad_code_verifier":
      return "That code is invalid or has expired. Please request a new one."
    case "weak_password":
      return "Password is too weak. Use at least 6 characters."
    case "same_password":
      return "Choose a password you haven't used before."
    case "email_address_invalid":
      return "Enter a valid email."
    case "signup_disabled":
      return "New account sign-ups are currently unavailable."
    case "provider_disabled":
      return "Google sign-in is not configured yet. Please use email and password."
    case "session_not_found":
    case "bad_jwt":
    case "refresh_token_not_found":
      return "Your session has expired. Please sign in again."
    default:
      break
  }
  if (e.statusCode === 429) return "Too many attempts. Please wait a moment and try again."
  if (typeof e.statusCode === "number" && e.statusCode >= 500)
    return "Something went wrong on our end. Please try again shortly."
  if (e.message && !/^unknown/i.test(e.message)) return e.message
  return fallback
}

// Maps OAuth callback failure codes (from /api/auth/callback redirects) to
// safe, user-facing messages. Never exposes OAuth internals.
function oauthErrorDisplay(code: string | null): string {
  switch (code) {
    case "oauth_cancelled":
      return "Google sign-in was cancelled. Please try again."
    case "oauth_exchange":
      return "We couldn't complete Google sign-in. Please try again."
    default:
      return "Google sign-in failed. Please try again or use email and password."
  }
}

function LoginInner() {
  const searchParams = useSearchParams()
  const { refresh } = useAuth()
  const [mode, setMode] = useState<Mode>("signin")
  const [view, setView] = useState<View>("auth")
  const [submitting, setSubmitting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const oauthErrorCode = searchParams.get("error")
  const [authError, setAuthError] = useState(
    oauthErrorCode ? oauthErrorDisplay(oauthErrorCode) : "",
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirm: "",
  })
  const [showPw, setShowPw] = useState<Record<string, boolean>>({})

  // Verification state (code method)
  const [verifyEmail, setVerifyEmail] = useState("")
  const [code, setCode] = useState("")
  const [verifySubmitting, setVerifySubmitting] = useState(false)
  const [verifyError, setVerifyError] = useState("")
  const [verifiedSuccess, setVerifiedSuccess] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState("")

  // Reset-password state (code method)
  const [resetEmail, setResetEmail] = useState("")
  const [resetStep, setResetStep] = useState<"request" | "code" | "newpass">("request")
  const [resetCode, setResetCode] = useState("")
  const [resetToken, setResetToken] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [resetSubmitting, setResetSubmitting] = useState(false)
  const [resetError, setResetError] = useState("")
  const [resetDone, setResetDone] = useState(false)

  const nextUrl = (() => {
    const next = searchParams.get("next")
    return next && next.startsWith("/") && !next.startsWith("//") ? next : "/profile"
  })()

  function set(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: "" }))
    setAuthError("")
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return
    const errs: Record<string, string> = {}
    if (!EMAIL_RE.test(form.email.trim())) errs.email = "Enter a valid email."
    if (form.password.length < 6) errs.password = "Password must be at least 6 characters."
    if (mode === "create") {
      if (!form.firstName.trim()) errs.firstName = "First name is required."
      if (!form.lastName.trim()) errs.lastName = "Last name is required."
      if (form.confirm !== form.password) errs.confirm = "Passwords do not match."
    }
    setErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSubmitting(true)
    setAuthError("")
    try {
      if (mode === "create") {
        const name = `${form.firstName.trim()} ${form.lastName.trim()}`.trim()
        const { data, error } = await signUpAction({
          email: form.email.trim(),
          password: form.password,
          name,
          redirectTo:
            typeof window !== "undefined"
              ? `${window.location.origin}/login`
              : undefined,
        })
        if (error) {
          throw new Error(authErrorDisplay(error, "Sign up failed. Please try again."))
        }
        if (data?.requireEmailVerification) {
          setVerifyEmail(form.email.trim())
          setVerifyError("")
          setCode("")
          setResendIn(RESEND_COOLDOWN_S)
          setView("verify")
          return
        }
        if (data?.user) {
          // Hard navigation: the server action has written the auth cookies,
          // and a full reload lets the proxy refresh the session before the
          // AuthProvider reads it. Avoids the client-side cookie-commit race.
          window.location.href = nextUrl
          return
        }
        throw new Error("Sign up failed. Please try again.")
      }

      const { data, error } = await signInAction({
        email: form.email.trim(),
        password: form.password,
      })
      if (error) {
        // Route to the email-verification flow when the account exists but its
        // email is not yet verified (backend: 403 / "Email verification
        // required"). The SDK reports this as code "FORBIDDEN" with the
        // human-readable hint in `message` / `nextActions`, so inspect the
        // whole error, not just the code.
        if (isVerificationError(error)) {
          setVerifyEmail(form.email.trim())
          setVerifyError("Please verify your email before signing in. A fresh verification code is on its way.")
          setCode("")
          setResendIn(RESEND_COOLDOWN_S)
          setView("verify")
          // Send a fresh verification code so the inbox has a valid one to use.
          resendVerificationEmailAction({
            email: form.email.trim(),
            redirectTo:
              typeof window !== "undefined" ? `${window.location.origin}/login` : undefined,
          })
            .then(({ error: resendError }) => {
              if (resendError) {
                setVerifyError(
                  "Please verify your email before signing in. If you don't receive a code, use Resend below.",
                )
              }
            })
            .catch(() => {
              setVerifyError(
                "Please verify your email before signing in. If you don't receive a code, use Resend below.",
              )
            })
          return
        }
        throw new Error(authErrorDisplay(error, "Invalid email or password."))
      }
      if (!data?.user) {
        throw new Error("Invalid email or password.")
      }
      // Hard navigation (see note above): avoids the server-action cookie
      // commit race so the session is restored reliably after sign-in.
      window.location.href = nextUrl
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleGoogleSignIn() {
    if (googleLoading || submitting) return
    setGoogleLoading(true)
    setAuthError("")
    try {
      const { url, error } = await initiateGoogleOAuthAction({
        redirectTo:
          typeof window !== "undefined"
            ? `${window.location.origin}/api/auth/callback`
            : "/api/auth/callback",
        next: nextUrl,
      })
      if (error || !url) {
        setAuthError("Google sign-in is unavailable right now. Please use email and password.")
        setGoogleLoading(false)
        return
      }
      window.location.href = url
    } catch {
      setAuthError("Google sign-in failed. Please try again or use email and password.")
      setGoogleLoading(false)
    }
  }

  async function verifyAccount() {
    if (verifySubmitting) return
    if (!/^\d{6}$/.test(code.trim())) {
      setVerifyError("Enter the 6-digit code from your email.")
      return
    }
    setVerifySubmitting(true)
    setVerifyError("")
    try {
      const { data, error } = await verifyEmailAction({
        email: verifyEmail,
        otp: code.trim(),
      })
      if (error) {
        setVerifyError(
          authErrorDisplay(error, "That code is invalid or has expired. Request a new one below."),
        )
        return
      }
      if (!data?.user) {
        setVerifyError("Verification could not be completed. Please try again.")
        return
      }
      await refresh()
      setVerifiedSuccess(true)
    } catch {
      setVerifyError("Verification could not be completed. Please try again.")
    } finally {
      setVerifySubmitting(false)
    }
  }

  async function resendVerification() {
    if (resending || resendIn > 0) return
    setResending(true)
    setResendMsg("")
    setVerifyError("")
    try {
      const { error } = await resendVerificationEmailAction({
        email: verifyEmail,
        redirectTo:
          typeof window !== "undefined" ? `${window.location.origin}/login` : undefined,
      })
      if (error) {
        setVerifyError(
          authErrorDisplay(error, "Could not resend the code right now. Please try again shortly."),
        )
        return
      }
      setResendMsg("A new code is on its way.")
      setResendIn(RESEND_COOLDOWN_S)
      const timer = window.setInterval(() => {
        setResendIn((s) => {
          if (s <= 1) {
            window.clearInterval(timer)
            return 0
          }
          return s - 1
        })
      }, 1000)
    } catch {
      setVerifyError("Could not resend the code right now. Please try again shortly.")
    } finally {
      setResending(false)
    }
  }

  async function requestReset() {
    if (resetSubmitting) return
    if (!EMAIL_RE.test(resetEmail.trim())) {
      setResetError("Enter a valid email address.")
      return
    }
    setResetSubmitting(true)
    setResetError("")
    try {
      const { error } = await sendResetPasswordEmailAction({
        email: resetEmail.trim(),
        redirectTo:
          typeof window !== "undefined" ? `${window.location.origin}/login` : undefined,
      })
      if (error) {
        // Do not reveal whether the email exists, but surface rate limits and
        // service failures honestly instead of claiming a code was sent.
        setResetError(
          authErrorDisplay(error, "We couldn't send a reset code right now. Please try again in a moment."),
        )
        return
      }
      setResetStep("code")
    } catch {
      // Do not reveal whether the email exists.
      setResetError("If an account exists for that email, a reset code has been sent.")
    } finally {
      setResetSubmitting(false)
    }
  }

  async function submitResetCode() {
    if (resetSubmitting) return
    if (!/^\d{6}$/.test(resetCode.trim())) {
      setResetError("Enter the 6-digit code from your email.")
      return
    }
    setResetSubmitting(true)
    setResetError("")
    try {
      const { data, error } = await exchangeResetPasswordTokenAction({
        email: resetEmail.trim(),
        code: resetCode.trim(),
      })
      if (error) {
        setResetError(
          authErrorDisplay(error, "That code is invalid or has expired. Please request a new one."),
        )
        return
      }
      if (!data?.token) {
        setResetError("That code is invalid or has expired. Please request a new one.")
        return
      }
      setResetToken(data.token)
      setResetStep("newpass")
    } catch {
      setResetError("We couldn't verify that code. Please request a new one.")
    } finally {
      setResetSubmitting(false)
    }
  }

  async function submitNewPassword() {
    if (resetSubmitting) return
    if (newPassword.length < 6) {
      setResetError("Password must be at least 6 characters.")
      return
    }
    setResetSubmitting(true)
    setResetError("")
    try {
      const { error } = await resetPasswordAction({
        newPassword,
        otp: resetToken,
      })
      if (error) {
        setResetError(
          authErrorDisplay(error, "We could not reset your password. Please request a new code."),
        )
        return
      }
      setResetDone(true)
    } catch {
      setResetError("We could not reset your password. Please request a new code.")
    } finally {
      setResetSubmitting(false)
    }
  }

  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
        <div className="auth">
          <p className="eyebrow" style={{ textAlign: "center" }}>
            Welcome to VELOUR
          </p>
          <h1 className="listing-title" style={{ textAlign: "center", marginTop: 10 }}>
            ACCOUNT
          </h1>

          {view === "verify" ? (
            <div
              style={{ textAlign: "center", padding: "24px 0", animation: "fade-up .4s var(--ease-lux)" }}
            >
              {verifiedSuccess ? (
                <>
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
                  <p className="serif" style={{ fontSize: 24 }}>
                    Email verified.
                  </p>
                  <p className="auth-success">
                    You are signed in. Welcome to VELOUR.
                  </p>
                  <button
                    type="button"
                    className="btn btn--dark"
                    onClick={() => {
                      window.location.href = nextUrl
                    }}
                  >
                    <span>Continue</span>
                  </button>
                </>
              ) : (
                <>
                  <p className="serif" style={{ fontSize: 24 }}>
                    Check your email.
                  </p>
                  <p className="auth-success">
                    We sent a 6-digit verification code to <strong>{verifyEmail}</strong>.
                    Enter it below to verify your account.
                  </p>
                  {verifyError && (
                    <p className="field-error" role="alert" style={{ marginTop: 12 }}>
                      {verifyError}
                    </p>
                  )}
                  {resendMsg && (
                    <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 12 }} aria-live="polite">
                      {resendMsg}
                    </p>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      verifyAccount()
                    }}
                    noValidate
                    style={{ maxWidth: 360, margin: "20px auto 0", textAlign: "left" }}
                  >
                    <div className="field">
                      <label htmlFor="verify-code">Verification code</label>
                      <input
                        id="verify-code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="000000"
                        value={code}
                        maxLength={6}
                        onChange={(e) => {
                          setCode(e.target.value.replace(/\D/g, ""))
                          setVerifyError("")
                        }}
                      />
                    </div>
                    <button type="submit" className="btn btn--dark btn--full" disabled={verifySubmitting}>
                      <span>{verifySubmitting ? "Verifying…" : "Verify Email"}</span>
                    </button>
                  </form>
                  <div style={{ marginTop: 16 }}>
                    <button
                      type="button"
                      className="text-link"
                      disabled={resending || resendIn > 0}
                      onClick={resendVerification}
                      style={{ fontSize: 13 }}
                    >
                      {resending
                        ? "Sending…"
                        : resendIn > 0
                          ? `Resend code in ${resendIn}s`
                          : "Resend verification email"}
                    </button>
                  </div>
                  <p className="auth-footnote" style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        setView("auth")
                        setMode("signin")
                        setVerifiedSuccess(false)
                        setForm((prev) => ({ ...prev, email: verifyEmail, password: "" }))
                      }}
                      style={{ fontSize: 12 }}
                    >
                      Back to sign in
                    </button>
                  </p>
                </>
              )}
            </div>
          ) : view === "reset" ? (
            <div style={{ padding: "24px 0", animation: "fade-up .4s var(--ease-lux)" }}>
              {resetDone ? (
                <div style={{ textAlign: "center" }}>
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
                  <p className="serif" style={{ fontSize: 24 }}>
                    Password updated.
                  </p>
                  <p className="auth-success">You can now sign in with your new password.</p>
                  <p className="auth-footnote" style={{ marginTop: 10, maxWidth: 380, marginInline: "auto" }}>
                    If your email is not yet verified, you&rsquo;ll be asked to verify it
                    before signing in.
                  </p>
                  <button type="button" className="btn btn--dark" onClick={() => {
                    setView("auth")
                    setMode("signin")
                    setResetDone(false)
                    setForm((prev) => ({ ...prev, email: resetEmail, password: "" }))
                  }}>
                    <span>Back to Sign In</span>
                  </button>
                </div>
              ) : (
                <>
                  <p className="serif" style={{ fontSize: 22, marginBottom: 8 }}>
                    Reset your password
                  </p>
                  {resetError && (
                    <p className="field-error" role="alert" style={{ marginTop: 12 }}>
                      {resetError}
                    </p>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (resetStep === "request") requestReset()
                      else if (resetStep === "code") submitResetCode()
                      else submitNewPassword()
                    }}
                    noValidate
                    style={{ maxWidth: 360, margin: "0 auto" }}
                  >
                    {resetStep === "request" && (
                      <div className="field">
                        <label htmlFor="reset-email">Email</label>
                        <input
                          id="reset-email"
                          type="email"
                          autoComplete="email"
                          value={resetEmail}
                          onChange={(e) => {
                            setResetEmail(e.target.value)
                            setResetError("")
                          }}
                        />
                      </div>
                    )}
                    {resetStep === "code" && (
                      <>
                        <p className="auth-success" style={{ marginBottom: 14 }}>
                          Enter the 6-digit code sent to <strong>{resetEmail}</strong>.
                        </p>
                        <div className="field">
                          <label htmlFor="reset-code">Reset code</label>
                          <input
                            id="reset-code"
                            inputMode="numeric"
                            placeholder="000000"
                            value={resetCode}
                            maxLength={6}
                            onChange={(e) => {
                              setResetCode(e.target.value.replace(/\D/g, ""))
                              setResetError("")
                            }}
                          />
                        </div>
                      </>
                    )}
                    {resetStep === "newpass" && (
                      <div className="field">
                        <label htmlFor="reset-newpass">New password</label>
                        <PasswordInput
                          id="reset-newpass"
                          value={newPassword}
                          autoComplete="new-password"
                          visible={!!showPw["reset-newpass"]}
                          onToggle={() =>
                            setShowPw((prev) => ({ ...prev, "reset-newpass": !prev["reset-newpass"] }))
                          }
                          onChange={(e) => {
                            setNewPassword(e.target.value)
                            setResetError("")
                          }}
                        />
                      </div>
                    )}
                    <button type="submit" className="btn btn--dark btn--full" disabled={resetSubmitting}>
                      <span>
                        {resetSubmitting
                          ? "Please wait…"
                          : resetStep === "request"
                            ? "Send Reset Code"
                            : resetStep === "code"
                              ? "Verify Code"
                              : "Update Password"}
                      </span>
                    </button>
                  </form>
                  <p className="auth-footnote" style={{ marginTop: 12, textAlign: "center" }}>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        setView("auth")
                        setMode("signin")
                        setResetError("")
                        setResetStep("request")
                        setForm((prev) => ({ ...prev, email: resetEmail, password: "" }))
                      }}
                      style={{ fontSize: 12 }}
                    >
                      Back to sign in
                    </button>
                  </p>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="auth-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  className={`auth-tab${mode === "signin" ? " auth-tab--active" : ""}`}
                  onClick={() => {
                    setMode("signin")
                    setErrors({})
                    setAuthError("")
                  }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "create"}
                  className={`auth-tab${mode === "create" ? " auth-tab--active" : ""}`}
                  onClick={() => {
                    setMode("create")
                    setErrors({})
                    setAuthError("")
                  }}
                >
                  Create Account
                </button>
              </div>

              {authError && (
                <p className="field-error" role="alert" style={{ textAlign: "center", marginTop: 16 }}>
                  {authError}
                </p>
              )}

              <button
                type="button"
                className="btn btn--outline btn--full auth-google"
                onClick={handleGoogleSignIn}
                disabled={googleLoading || submitting}
                aria-label="Continue with Google"
              >
                <GoogleIcon size={16} />
                <span>{googleLoading ? "Connecting to Google…" : "Continue with Google"}</span>
              </button>
              <div className="auth-divider" role="separator" aria-label="or continue with email">
                <span>OR</span>
              </div>

              <form onSubmit={submit} noValidate key={mode}>
                {mode === "create" && (
                  <div className="form-grid--2" style={{ display: "grid" }}>
                    <Field id="firstName" label="First Name" error={errors.firstName}>
                      <input
                        id="firstName"
                        autoComplete="given-name"
                        value={form.firstName}
                        onChange={(e) => set("firstName", e.target.value)}
                      />
                    </Field>
                    <Field id="lastName" label="Last Name" error={errors.lastName}>
                      <input
                        id="lastName"
                        autoComplete="family-name"
                        value={form.lastName}
                        onChange={(e) => set("lastName", e.target.value)}
                      />
                    </Field>
                  </div>
                )}
                <Field id="email" label="Email" error={errors.email}>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                  />
                </Field>
                <Field id="password" label="Password" error={errors.password}>
                  <PasswordInput
                    id="password"
                    value={form.password}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    visible={!!showPw["password"]}
                    onToggle={() =>
                      setShowPw((prev) => ({ ...prev, password: !prev["password"] }))
                    }
                    onChange={(e) => set("password", e.target.value)}
                  />
                </Field>
                {mode === "create" && (
                  <Field id="confirm" label="Confirm Password" error={errors.confirm}>
                    <PasswordInput
                      id="confirm"
                      value={form.confirm}
                      autoComplete="new-password"
                      visible={!!showPw["confirm"]}
                      onToggle={() =>
                        setShowPw((prev) => ({ ...prev, confirm: !prev["confirm"] }))
                      }
                      onChange={(e) => set("confirm", e.target.value)}
                    />
                  </Field>
                )}
                <button type="submit" className="btn btn--dark btn--full" disabled={submitting || googleLoading}>
                  <span>{submitting ? "Please wait…" : mode === "signin" ? "Sign In" : "Create Account"}</span>
                </button>
                {mode === "signin" && (
                  <p className="auth-footnote">
                    Forgot your password?{" "}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setResetEmail(form.email.trim())
                        setResetStep("request")
                        setResetError("")
                        setView("reset")
                      }}
                    >
                      Reset it
                    </button>
                  </p>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  )
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  visible,
  onToggle,
}: {
  id: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  autoComplete?: string
  visible: boolean
  onToggle: () => void
}) {
  return (
    <div style={{ position: "relative" }}>
      <input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        style={{ paddingRight: 46 }}
      />
      <button
        type="button"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={id}
        onClick={onToggle}
        style={{
          position: "absolute",
          right: 3,
          top: 4,
          width: 40,
          height: 40,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: "transparent",
          border: "none",
          padding: 0,
          margin: 0,
          cursor: "pointer",
          color: "var(--muted)",
          zIndex: 5,
          pointerEvents: "auto",
        }}
      >
        {visible ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
      </button>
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