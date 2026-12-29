import "server-only"

// lib/supabase/admin.ts - Service-role client for trusted server-side writes.
// SECURITY: SUPABASE_SERVICE_ROLE_KEY bypasses RLS. Never import this module
// from a Client Component.

import { createClient, type SupabaseClient } from "@supabase/supabase-js"

export function createSupabaseAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Supabase admin configuration missing. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    )
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
