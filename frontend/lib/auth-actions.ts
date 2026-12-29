"use server"

// Server actions for all Supabase auth mutations. Auth mutations run on the
// server so @supabase/ssr writes the session cookies on this app's own domain.
// Client components only call these actions and read the result.

import { cookies } from "next/headers"
import { createSupabaseServerClient } from "./supabase/server"

interface SdkErrorLike {
  message?: string
  error?: string
  statusCode?: number
}

function serializeError(err: unknown): SdkErrorLike | null {
  if (!err || typeof err !== "object") return null
  const e = err as {
    message?: string
    code?: string
    name?: string
    status?: number
  }
  return {
    message: e.message,
    error: e.code ?? e.name,
    statusCode: e.status,
  }
}

export async function signUpAction(input: {
  email: string
  password: string
  name?: string
  redirectTo?: string
}) {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { name: input.name ?? "", full_name: input.name ?? "" },
      emailRedirectTo: input.redirectTo,
    },
  })
  if (error) return { data: null, error: serializeError(error) }
  return {
    data: {
      user: data.user
        ? { id: data.user.id, email: data.user.email ?? "" }
        : null,
      requireEmailVerification: !data.session,
    },
    error: null,
  }
}

// Starts the Google OAuth (PKCE) flow server-side. @supabase/ssr stores the
// PKCE verifier in an httpOnly cookie; the callback route exchanges the code.
export async function initiateGoogleOAuthAction(input: {
  redirectTo: string
  next?: string
}) {
  const cookieStore = await cookies()
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: input.redirectTo,
      skipBrowserRedirect: true,
    },
  })
  if (error || !data?.url) {
    return {
      url: null,
      error: serializeError(error ?? new Error("Could not start Google sign-in")),
    }
  }

  const isProd = process.env.NODE_ENV === "production"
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
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.signInWithPassword(input)
  if (error) return { data: null, error: serializeError(error) }
  return {
    data: {
      user: data.user ? { id: data.user.id, email: data.user.email ?? "" } : null,
    },
    error: null,
  }
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.auth.signOut()
  return { error: serializeError(error) }
}

export async function verifyEmailAction(input: { email: string; otp: string }) {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.verifyOtp({
    email: input.email,
    token: input.otp,
    type: "signup",
  })
  if (error) return { data: null, error: serializeError(error) }
  return {
    data: { user: data.user ? { id: data.user.id, email: data.user.email ?? "" } : null },
    error: null,
  }
}

export async function resendVerificationEmailAction(input: {
  email: string
  redirectTo?: string
}) {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.resend({
    type: "signup",
    email: input.email,
    options: { emailRedirectTo: input.redirectTo },
  })
  return { data, error: serializeError(error) }
}

export async function sendResetPasswordEmailAction(input: {
  email: string
  redirectTo?: string
}) {
  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.auth.resetPasswordForEmail(input.email, {
    redirectTo: input.redirectTo,
  })
  return { data: null, error: serializeError(error) }
}

export async function exchangeResetPasswordTokenAction(input: {
  email: string
  code: string
}) {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.verifyOtp({
    email: input.email,
    token: input.code,
    type: "recovery",
  })
  if (error || !data.user) {
    return {
      data: null,
      error: serializeError(error ?? new Error("Invalid or expired reset code")),
    }
  }
  return { data: { token: "verified" }, error: null }
}

export async function resetPasswordAction(input: {
  newPassword: string
  otp: string
}) {
  if (!input.otp) {
    return { data: null, error: { message: "Reset session missing. Request a new code." } }
  }
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.updateUser({
    password: input.newPassword,
  })
  return { data: data.user ? { user: { id: data.user.id } } : null, error: serializeError(error) }
}

export async function updateProfileAction(fields: Record<string, unknown>) {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.updateUser({ data: fields })
  return { data: data.user ? { user: { id: data.user.id } } : null, error: serializeError(error) }
}
