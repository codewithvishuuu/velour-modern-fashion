// lib/supabase/client.ts - Browser client for Client Components.
// @supabase/ssr reads/writes the session cookies on this app's own domain, so
// sessions are shared with Server Components, Server Actions and Route Handlers.

import { createBrowserClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"

let browserClient: SupabaseClient | null = null

export function getSupabaseBrowserClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    throw new Error(
      "Supabase configuration missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    )
  }
  if (!browserClient) {
    browserClient = createBrowserClient(url, anonKey)
  }
  return browserClient
}

// Lazy proxy so importing this module during SSR/build does not throw when
// public env vars are absent; the real client is created on first browser use.
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getSupabaseBrowserClient()
    const value = client[prop as keyof SupabaseClient]
    return typeof value === "function" ? value.bind(client) : value
  },
})
