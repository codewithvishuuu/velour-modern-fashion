// app/api/auth/callback/route.ts - Google OAuth (PKCE) callback.
// Exchanges the Supabase auth code for a session on this app's domain, then
// redirects to the remembered destination.

import { cookies } from "next/headers"
import { NextResponse, type NextRequest } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"

function safeNext(value: string | null | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/profile"
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")
  const oauthError =
    request.nextUrl.searchParams.get("error") ??
    request.nextUrl.searchParams.get("error_description")

  const cookieStore = await cookies()
  const storedNext = cookieStore.get("velour_oauth_next")?.value

  if (oauthError || !code) {
    if (oauthError) {
      console.warn("OAuth callback failed", { error: oauthError })
    }
    cookieStore.delete("velour_oauth_next")
    return NextResponse.redirect(
      new URL(`/login?error=oauth_${oauthError ? "cancelled" : "failed"}`, request.url),
    )
  }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error("OAuth code exchange failed", error.message)
    return NextResponse.redirect(new URL("/login?error=oauth_exchange", request.url))
  }

  const response = NextResponse.redirect(new URL(safeNext(storedNext), request.url))
  response.cookies.delete("velour_oauth_next")
  return response
}
