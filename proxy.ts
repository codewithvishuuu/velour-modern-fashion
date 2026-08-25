// proxy.ts — Next.js 16 Proxy (replaces middleware.ts).
// Refreshes the InsForge session server-side on every page request so Server
// Components and Client Components see a fresh session before rendering. This
// prevents the "logged out after refresh" bug: the access-token cookie is set
// here (same-origin) instead of relying on a cross-origin client-side refresh.

import { NextResponse, type NextRequest } from "next/server"
import { updateSession } from "@insforge/sdk/ssr/middleware"

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL
const anonKey = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request })

  await updateSession({
    baseUrl,
    anonKey,
    requestCookies: request.cookies,
    responseCookies: response.cookies,
  })

  return response
}

export const config = {
  // Refresh the session for page routes, but skip static assets, images,
  // fonts and API route handlers.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images|api/|api/auth/refresh).*)",
  ],
}
