// lib/insforge/public.ts — Anon-keyed client for PUBLIC data reads (the
// products table has a public-read RLS policy). Safe to use in both Server
// Components (SSG) and Client Components. Never used for authenticated data.

import { createClient } from "@insforge/sdk"

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL
const anonKey = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY

if (!baseUrl || !anonKey) {
  throw new Error(
    "InsForge configuration missing. Set NEXT_PUBLIC_INSFORGE_BASE_URL and NEXT_PUBLIC_INSFORGE_ANON_KEY.",
  )
}

export const publicInsforge = createClient({
  baseUrl,
  anonKey,
})
