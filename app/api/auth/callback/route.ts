// app/api/auth/callback/route.ts — Google OAuth (PKCE) callback. Exchanges
// the insforge_code for a session using the httpOnly code-verifier cookie set
// by initiateGoogleOAuthAction, writes the standard InsForge auth cookies on
// this app's domain (same architecture as email/password sign-in), then
// redirects to the remembered destination.

import { cookies } from "next/headers"
import { NextResponse, type NextRequest } from "next/server"
import { createAuthActions, createServerClient } from "@insforge/sdk/ssr"

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL
const anonKey = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY

function safeNext(value: string | null | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/profile"
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("insforge_code")
  const oauthError =
    request.nextUrl.searchParams.get("error") ??
    request.nextUrl.searchParams.get("error_description")

  const cookieStore = await cookies()
  const storedNext = cookieStore.get("velour_oauth_next")?.value

  if (oauthError || !code) {
    // User cancelled consent or the provider/backend rejected the flow.
    if (oauthError) {
      console.warn("OAuth callback failed", { error: oauthError })
    }
    cookieStore.delete("velour_oauth_next")
    return NextResponse.redirect(
      new URL(`/login?error=oauth_${oauthError ? "cancelled" : "failed"}`, request.url),
    )
  }

  const codeVerifier = cookieStore.get("insforge_code_verifier")?.value
  if (!codeVerifier) {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", request.url))
  }

  const response = NextResponse.redirect(
    new URL(safeNext(storedNext), request.url),
  )
  const auth = createAuthActions({
    baseUrl,
    anonKey,
    requestCookies: request.cookies,
    responseCookies: response.cookies,
  })
  const { data, error } = await auth.exchangeOAuthCode(code, codeVerifier)
  if (error || !data?.user) {
    console.error("OAuth code exchange failed", error ?? "no user in response")
    return NextResponse.redirect(new URL("/login?error=oauth_exchange", request.url))
  }

  // First Google login: fill any EMPTY profile fields from the Google
  // identity. Never overwrites user-edited values on later logins.
  try {
    const accessToken = response.cookies.get("insforge_access_token")?.value
    if (accessToken) {
      const profile = (data.user.profile ?? {}) as { name?: string; avatar_url?: string }
      const metadata = (data.user.metadata ?? {}) as Record<string, unknown>
      const updates: Record<string, unknown> = {}
      if (!profile.name) {
        const googleName = [metadata.name, metadata.full_name].find(
          (v): v is string => typeof v === "string" && v.trim().length > 0,
        )
        if (googleName) updates.name = googleName.trim()
      }
      if (!profile.avatar_url && typeof metadata.picture === "string" && metadata.picture) {
        updates.avatar_url = metadata.picture
      }
      if (Object.keys(updates).length > 0) {
        const client = createServerClient({ baseUrl, anonKey, accessToken })
        await client.auth.setProfile(updates)
      }
    }
  } catch (profileError) {
    // Non-fatal: sign-in must succeed even if profile enrichment fails.
    console.warn("Google profile population skipped", profileError)
  }

  response.cookies.delete("insforge_code_verifier")
  response.cookies.delete("velour_oauth_next")

  return response
}
