"use server"

// Server actions for all InsForge auth mutations. Auth mutations must run on
// the server (createAuthActions / createServerClient) so the httpOnly refresh
// cookie and the JS-readable access-token cookie are set on this app's own
// domain. Client components only ever call these actions and read the result.

import { cookies } from "next/headers"
import { createAuthActions } from "@insforge/sdk/ssr"
import { createInsForgeServerClient } from "./insforge/server"

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL
const anonKey = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY

interface SdkErrorLike {
  message?: string
  error?: string
  statusCode?: number
  nextActions?: string
}

function serializeError(err: unknown): SdkErrorLike | null {
  if (!err || typeof err !== "object") return null
  const e = err as {
    message?: string
    error?: string
    statusCode?: number
    nextActions?: string
  }
  return {
    message: e.message,
    error: e.error,
    statusCode: e.statusCode,
    nextActions: e.nextActions,
  }
}

async function authActions() {
  return createAuthActions({ baseUrl, anonKey, cookies: await cookies() })
}

export async function signUpAction(input: {
  email: string
  password: string
  name?: string
  redirectTo?: string
}) {
  const auth = await authActions()
  const { data, error } = await auth.signUp(input)
  return { data, error: serializeError(error) }
}

// Starts the Google OAuth (PKCE) flow server-side so the code verifier never
// touches client JavaScript. Returns the provider URL for the browser to
// navigate to; the callback route completes the exchange and sets the
// standard InsForge auth cookies (same session architecture as email/password).
export async function initiateGoogleOAuthAction(input: {
  redirectTo: string
  next?: string
}) {
  const cookieStore = await cookies()
  const auth = await authActions()
  const { data, error } = await auth.signInWithOAuth("google", {
    redirectTo: input.redirectTo,
    skipBrowserRedirect: true,
  })
  if (error || !data?.url || !data.codeVerifier) {
    return {
      url: null,
      error: serializeError(error ?? new Error("Could not start Google sign-in")),
    }
  }

  const isProd = process.env.NODE_ENV === "production"
  cookieStore.set("insforge_code_verifier", data.codeVerifier, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  })
  // Remember the post-login destination outside the redirect URI so the
  // backend can append its own query parameters safely.
  if (input.next && input.next.startsWith("/") && !input.next.startsWith("//")) {
    cookieStore.set("velour_oauth_next", input.next, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    })
  }
  return { url: data.url, error: null }
}

export async function signInAction(input: { email: string; password: string }) {
  const auth = await authActions()
  const { data, error } = await auth.signInWithPassword(input)
  return { data, error: serializeError(error) }
}

export async function signOutAction() {
  const auth = await authActions()
  const { error } = await auth.signOut()
  return { error: serializeError(error) }
}

export async function verifyEmailAction(input: { email: string; otp: string }) {
  const auth = await authActions()
  const { data, error } = await auth.verifyEmail(input)
  return { data, error: serializeError(error) }
}

export async function resendVerificationEmailAction(input: {
  email: string
  redirectTo?: string
}) {
  const client = await createInsForgeServerClient()
  const { data, error } = await client.auth.resendVerificationEmail(input)
  return { data, error: serializeError(error) }
}

export async function sendResetPasswordEmailAction(input: {
  email: string
  redirectTo?: string
}) {
  const client = await createInsForgeServerClient()
  const { data, error } = await client.auth.sendResetPasswordEmail(input)
  return { data, error: serializeError(error) }
}

export async function exchangeResetPasswordTokenAction(input: {
  email: string
  code: string
}) {
  const client = await createInsForgeServerClient()
  const { data, error } = await client.auth.exchangeResetPasswordToken(input)
  return { data, error: serializeError(error) }
}

export async function resetPasswordAction(input: {
  newPassword: string
  otp: string
}) {
  const client = await createInsForgeServerClient()
  const { data, error } = await client.auth.resetPassword(input)
  return { data, error: serializeError(error) }
}

export async function updateProfileAction(fields: Record<string, unknown>) {
  const client = await createInsForgeServerClient()
  const { data, error } = await client.auth.setProfile(fields)
  return { data, error: serializeError(error) }
}
