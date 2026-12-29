// lib/supabase/public.ts - Anon-keyed client for PUBLIC product reads.
// products has a public-read RLS policy; never use this for authenticated data.
// Returns null when env vars are absent so the app can fall back to the
// committed local catalogue for offline builds/previews.

import { createClient, type SupabaseClient } from "@supabase/supabase-js"

let publicClient: SupabaseClient | null = null

export function getPublicSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) return null
  if (!publicClient) {
    publicClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return publicClient
}
