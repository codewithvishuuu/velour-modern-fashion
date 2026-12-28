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
import type { User } from "@supabase/supabase-js"
import { signOutAction, updateProfileAction } from "./auth-actions"
import { supabase } from "./supabase"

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

function mapUser(user: User): AuthUser {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  return {
    id: user.id,
    email: user.email ?? "",
    emailVerified: Boolean(user.email_confirmed_at ?? user.confirmed_at),
    createdAt: user.created_at ?? "",
    profile: {
      name: (meta.name ?? meta.full_name) as string | undefined,
      phone: meta.phone as string | undefined,
      address: meta.address as string | undefined,
      ...meta,
    },
  }
}

// Restore the session through the Supabase browser client. @supabase/ssr
// stores the session in app-domain cookies and validates it with Supabase Auth.
async function restoreSession(): Promise<AuthUser | null> {
  try {
    const { data, error } = await supabase.auth.getUser()
    if (error || !data.user) return null
    return mapUser(data.user)
  } catch {
    return null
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
