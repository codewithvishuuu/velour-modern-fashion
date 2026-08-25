"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { signOutAction, updateProfileAction } from "./auth-actions"
interface AuthUser {
  id: string
  email: string
  emailVerified: boolean
  createdAt: string
  profile: {
    name?: string
    phone?: string
    address?: string
    [key: string]: unknown
  } | null
}

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  signOut: () => Promise<void>
  refresh: () => Promise<AuthUser | null>
  updateProfile: (fields: Record<string, unknown>) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function mapUser(sdkUser: {
  id: string
  email: string
  emailVerified?: boolean
  createdAt?: string
  profile?: Record<string, unknown> | null
}): AuthUser {
  return {
    id: sdkUser.id,
    email: sdkUser.email,
    emailVerified: sdkUser.emailVerified ?? false,
    createdAt: sdkUser.createdAt ?? "",
    profile: sdkUser.profile
      ? {
          name: (sdkUser.profile.name as string) ?? undefined,
          phone: (sdkUser.profile.phone as string) ?? undefined,
          address: (sdkUser.profile.address as string) ?? undefined,
          ...sdkUser.profile,
        }
      : null,
  }
}

// Restore the session through the app's own `/api/auth/refresh` route. That
// route (createRefreshAuthRouter) reads the httpOnly `insforge_refresh_token`
// cookie on this app's domain, exchanges it for a fresh session on the
// InsForge backend, writes the new auth cookies here, and returns the current
// user. Because it is same-origin, the httpOnly cookie is actually sent — the
// SDK browser client's auth.getCurrentUser() instead attempts a cross-origin
// refresh against the backend origin, where the app-domain cookie never
// arrives, so its refresh fails and the user appears logged out on reload.
async function restoreSession(): Promise<AuthUser | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    })
    if (!res.ok) return null
    const body = (await res.json().catch(() => null)) as {
      user?: AuthUser
      accessToken?: string
    } | null
    if (!body?.user) return null
    return mapUser(body.user)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const mountedRef = useRef(true)

  // Restore the session before any protected page decides the user is
  // unauthenticated. loading stays true until restoration settles, so there
  // is never a flash of incorrect logged-out UI.
  useEffect(() => {
    mountedRef.current = true
    let cancelled = false
    restoreSession()
      .then((next) => {
        if (mountedRef.current && !cancelled) setUser(next)
      })
      .finally(() => {
        if (mountedRef.current && !cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      mountedRef.current = false
    }
  }, [])

  const refresh = useCallback(async () => {
    try {
      const next = await restoreSession()
      if (mountedRef.current) setUser(next)
      return next
    } catch {
      if (mountedRef.current) setUser(null)
      return null
    }
  }, [])

  const updateProfile = useCallback(
    async (fields: Record<string, unknown>) => {
      await updateProfileAction(fields)
      await refresh()
    },
    [refresh],
  )

  const signOut = useCallback(async () => {
    await signOutAction()
    if (mountedRef.current) setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, loading, signOut, refresh, updateProfile }),
    [user, loading, signOut, refresh, updateProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
