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
import { PRODUCTS } from "./catalogue"
import type { Product } from "./data"
import { insforge } from "./insforge"
import { useAuth } from "./auth"

// Re-exported so existing client imports keep working; the canonical
// definition lives in lib/order-pricing.ts alongside the server-side rules.
export { FREE_SHIPPING_THRESHOLD } from "./order-pricing"

const CART_KEY = "velour-cart-v1"
const WISHLIST_KEY = "velour-wishlist-v1"

export interface CartItem {
  productId: string
  size: string
  qty: number
}

interface CartLine extends CartItem {
  product: Product
  lineTotal: number
}

interface CartContextValue {
  items: CartItem[]
  lines: CartLine[]
  count: number
  subtotal: number
  hydrated: boolean
  add: (productId: string, size: string, qty?: number) => void
  remove: (productId: string, size: string) => void
  updateQty: (productId: string, size: string, qty: number) => void
  clear: () => void
}

interface WishlistContextValue {
  ids: Set<string>
  toggle: (id: string) => boolean
  has: (id: string) => boolean
}

const CartContext = createContext<CartContextValue | null>(null)
const WishlistContext = createContext<WishlistContextValue | null>(null)

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function itemKey(productId: string, size: string) {
  return `${productId}::${size}`
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [wishlist, setWishlist] = useState<Set<string>>(new Set())
  const [hydrated, setHydrated] = useState(false)
  const { user } = useAuth()

  // Last quantities successfully mirrored to the server cart (per user).
  const syncedRef = useRef<Map<string, number>>(new Map())
  // Suppresses write-through while a merge/restore is being applied.
  const mergingRef = useRef(false)

  // Read persisted state only after mount to avoid SSR hydration mismatch.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(readStorage<CartItem[]>(CART_KEY, []))
    setWishlist(new Set(readStorage<string[]>(WISHLIST_KEY, [])))
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(items))
    } catch {
      /* storage unavailable — cart stays in memory */
    }
  }, [items, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(WISHLIST_KEY, JSON.stringify([...wishlist]))
    } catch {
      /* ignore */
    }
  }, [wishlist, hydrated])

  // Serialized write queue: concurrent pushes (merge + write-through) run one
  // at a time so identical rows can never race to insert.
  const pushChainRef = useRef<Promise<void>>(Promise.resolve())

  const pushDiff = useCallback(
    async (userId: string, next: CartItem[]) => {
      const run = async () => {
        const nextMap = new Map(next.map((i) => [itemKey(i.productId, i.size), i.qty]))
        const prev = syncedRef.current
        // Deletes: rows synced before but removed now.
        for (const key of prev.keys()) {
          if (!nextMap.has(key)) {
            const [productId, size] = key.split("::")
            await insforge.database
              .from("carts")
              .delete()
              .eq("user_id", userId)
              .eq("product_id", productId)
              .eq("size", size)
          }
        }
        // Inserts / updates, executed sequentially in queue order.
        for (const [key, qty] of nextMap) {
          const before = prev.get(key)
          if (before === qty) continue
          const [productId, size] = key.split("::")
          if (before === undefined) {
            const res = await insforge.database.from("carts").insert({
              user_id: userId,
              product_id: productId,
              size,
              quantity: qty,
            })
            // Lost an insert race (row already exists) — align the quantity.
            const err = res?.error as { statusCode?: number; message?: string } | null
            if (err && (err.statusCode === 409 || /duplicate|conflict/i.test(err.message ?? ""))) {
              await insforge.database
                .from("carts")
                .update({ quantity: qty, updated_at: new Date().toISOString() })
                .eq("user_id", userId)
                .eq("product_id", productId)
                .eq("size", size)
            }
          } else {
            await insforge.database
              .from("carts")
              .update({ quantity: qty, updated_at: new Date().toISOString() })
              .eq("user_id", userId)
              .eq("product_id", productId)
              .eq("size", size)
          }
        }
        syncedRef.current = nextMap
      }
      // Chain onto the queue; each caller awaits its own turn.
      const chained = pushChainRef.current.then(run, run)
      pushChainRef.current = chained.catch(() => {})
      await chained
    },
    [],
  )

  // On sign-in: pull the server cart and merge it with the guest cart.
  // On sign-out (an actual transition, not initial load): drop the local cart
  // so it never leaks between sessions.
  const prevUserIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (!hydrated) return
    let cancelled = false
    const prevUserId = prevUserIdRef.current
    prevUserIdRef.current = user?.id ?? null
    if (user) {
      ;(async () => {
        try {
          // Block write-through until the initial merge has completed so the
          // empty pre-reload baseline can't cause redundant inserts (409).
          mergingRef.current = true
          const { data } = await insforge.database
            .from("carts")
            .select("*")
            .order("updated_at", { ascending: true })
          if (cancelled || !data) {
            if (!cancelled) mergingRef.current = false
            return
          }
          const serverMap = new Map<string, number>()
          for (const row of data as Array<{ product_id: string; size: string; quantity: number }>) {
            serverMap.set(itemKey(row.product_id, row.size), row.quantity)
          }
          const localMap = new Map(
            readStorage<CartItem[]>(CART_KEY, []).map((i) => [
              itemKey(i.productId, i.size),
              i.qty,
            ]),
          )
          // Union of both carts; conflicting quantities take the larger value.
          const mergedMap = new Map(serverMap)
          for (const [key, qty] of localMap) {
            mergedMap.set(key, Math.max(mergedMap.get(key) ?? 0, qty))
          }
          const merged: CartItem[] = [...mergedMap].map(([key, qty]) => {
            const [productId, size] = key.split("::")
            return { productId, size, qty }
          })
          // Seed the synced baseline from the server so existing rows are not
          // re-inserted; pushDiff then only writes the true delta.
          syncedRef.current = new Map(serverMap)
          setItems(merged)
          // Mirror the merged result back so both sides are identical.
          const known = new Set(PRODUCTS.map((p) => p.id))
          const valid = merged.filter((i) => known.has(i.productId))
          await pushDiff(user.id, valid)
          if (!cancelled) mergingRef.current = false
        } catch {
          if (!cancelled) mergingRef.current = false
        }
      })()
    } else if (prevUserId !== null) {
      // Actual sign-out transition — start from an empty local cart.
      syncedRef.current = new Map()
      mergingRef.current = true
      queueMicrotask(() => {
        setItems([])
        mergingRef.current = false
      })
    }
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, user?.id])

  // Write-through: whenever items change for an authenticated user (and the
  // change did not originate from a merge), mirror the difference upstream.
  useEffect(() => {
    if (!hydrated || !user || mergingRef.current) return
    const userId = user.id
    const snapshot = items
    ;(async () => {
      try {
        await pushDiff(userId, snapshot)
      } catch {
        /* keep optimistic local state; retried on next change */
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, hydrated, user?.id])

  const add = useCallback((productId: string, size: string, qty = 1) => {
    setItems((prev) => {
      const existing = prev.find(
        (i) => i.productId === productId && i.size === size,
      )
      if (existing) {
        return prev.map((i) =>
          i.productId === productId && i.size === size
            ? { ...i, qty: i.qty + qty }
            : i,
        )
      }
      return [...prev, { productId, size, qty }]
    })
  }, [])

  const remove = useCallback((productId: string, size: string) => {
    setItems((prev) =>
      prev.filter((i) => !(i.productId === productId && i.size === size)),
    )
  }, [])

  const updateQty = useCallback(
    (productId: string, size: string, qty: number) => {
      setItems((prev) =>
        qty < 1
          ? prev
          : prev.map((i) =>
              i.productId === productId && i.size === size ? { ...i, qty } : i,
            ),
      )
    },
    [],
  )

  const clear = useCallback(() => setItems([]), [])

  const toggle = useCallback((id: string) => {
    let added = false
    setWishlist((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
        added = true
      }
      return next
    })
    return added
  }, [])

  const lines = useMemo<CartLine[]>(() => {
    return items.flatMap((item) => {
      const product = PRODUCTS.find((p) => p.id === item.productId)
      if (!product) return []
      return [
        {
          ...item,
          product,
          lineTotal: product.price * item.qty,
        },
      ]
    })
  }, [items])

  const count = useMemo(() => items.reduce((sum, i) => sum + i.qty, 0), [items])
  const subtotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.lineTotal, 0),
    [lines],
  )

  const cartValue = useMemo<CartContextValue>(
    () => ({
      items,
      lines,
      count,
      subtotal,
      hydrated,
      add,
      remove,
      updateQty,
      clear,
    }),
    [items, lines, count, subtotal, hydrated, add, remove, updateQty, clear],
  )

  const wishlistValue = useMemo<WishlistContextValue>(
    () => ({
      ids: wishlist,
      toggle,
      has: (id: string) => wishlist.has(id),
    }),
    [wishlist, toggle],
  )

  return (
    <CartContext.Provider value={cartValue}>
      <WishlistContext.Provider value={wishlistValue}>
        {children}
      </WishlistContext.Provider>
    </CartContext.Provider>
  )
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error("useCart must be used within StoreProvider")
  return ctx
}

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error("useWishlist must be used within StoreProvider")
  return ctx
}

