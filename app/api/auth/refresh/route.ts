// app/api/auth/refresh/route.ts — Refresh endpoint used by the SSR browser
// client. Proxies to the InsForge mobile refresh endpoint (which returns the
// full session including the user) and sets the auth cookies on this app's
// domain, so sessions survive page refreshes.

import { createRefreshAuthRouter } from "@insforge/sdk/ssr"

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL
const anonKey = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY

export const { POST } = createRefreshAuthRouter({ baseUrl, anonKey })
