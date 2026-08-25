// lib/insforge/server.ts — Server client for Server Components, Route
// Handlers and Server Actions. Reads the httpOnly refresh cookie so the
// server can perform authenticated requests and auth mutations.

import { cookies } from "next/headers"
import { createServerClient } from "@insforge/sdk/ssr"

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL
const anonKey = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY

export async function createInsForgeServerClient() {
  return createServerClient({
    baseUrl,
    anonKey,
    cookies: await cookies(),
  })
}
