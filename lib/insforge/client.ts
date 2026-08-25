// lib/insforge/client.ts — Browser client for Client Components.
// Uses the official InsForge SSR browser client: reads the short-lived
// `insforge_access_token` cookie and refreshes through the app's own
// `/api/auth/refresh` route so the session survives page refreshes.

import { createBrowserClient } from "@insforge/sdk/ssr"

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL
const anonKey = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY

if (!baseUrl || !anonKey) {
  throw new Error(
    "InsForge configuration missing. Set NEXT_PUBLIC_INSFORGE_BASE_URL and NEXT_PUBLIC_INSFORGE_ANON_KEY.",
  )
}

export const insforge = createBrowserClient({
  baseUrl,
  anonKey,
  refreshUrl: "/api/auth/refresh",
})

export const INSFORGE_BASE_URL = baseUrl
