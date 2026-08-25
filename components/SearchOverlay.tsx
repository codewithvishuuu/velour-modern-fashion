"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { CloseIcon, SearchIcon } from "./Icons"
import { formatPrice } from "@/lib/format"

interface Suggestion {
  id: string
  name: string
  subcategory: string
  price: number
  image: string | null
}

const RECENT_KEY = "velour-recent-searches"
const POPULAR = ["Wool coat", "Blazer", "Denim", "Cashmere", "Dress", "Linen"]

function loadRecent(): string[] {
  if (typeof window === "undefined") return []
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[]
  } catch {
    return []
  }
}

/**
 * Full-screen search overlay. Conditionally mounted by Navbar when opened,
 * so internal state starts fresh on every open.
 */
export default function SearchOverlay({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("")
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [recent] = useState<string[]>(loadRecent)
  const inputRef = useRef<HTMLInputElement>(null)
  const router = useRouter()

  useEffect(() => {
    document.body.classList.add("no-scroll")
    const t = setTimeout(() => inputRef.current?.focus(), 80)
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener("keydown", onKey)
      document.body.classList.remove("no-scroll")
    }
  }, [onClose])

  // Debounced live suggestions against the mock API layer.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) return
    const controller = new AbortController()
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error("search failed")
        const data = (await res.json()) as { products: Suggestion[] }
        setSuggestions(data.products)
      } catch {
        /* aborted or offline — keep previous suggestions */
      }
    }, 180)
    return () => {
      clearTimeout(t)
      controller.abort()
    }
  }, [query])

  function onQueryChange(value: string) {
    setQuery(value)
    if (value.trim().length < 2) setSuggestions([])
  }

  function commitSearch(q: string) {
    const term = q.trim()
    if (!term) return
    try {
      const next = [term, ...recent.filter((r) => r !== term)].slice(0, 6)
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
    onClose()
    router.push(`/search?q=${encodeURIComponent(term)}`)
  }

  return (
    <div
      className="search-overlay search-overlay--open search-overlay--mounted"
      role="dialog"
      aria-modal="true"
      aria-label="Search VELOUR"
    >
      <div className="search-overlay__head">
        <SearchIcon size={22} />
        <input
          ref={inputRef}
          type="search"
          className="search-overlay__input"
          placeholder="Search products…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && commitSearch(query)}
          aria-label="Search products"
        />
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close search">
          <CloseIcon size={20} />
        </button>
      </div>

      <div className="search-overlay__body">
        <div className="search-overlay__inner">
          {suggestions.length === 0 && query.trim().length >= 2 && (
            <p className="search-empty">
              No matches for &ldquo;{query.trim()}&rdquo;. Try a different term or browse the
              collections.
            </p>
          )}

          {suggestions.length > 0 && (
            <>
              <p className="search-label">Suggestions</p>
              <div className="search-results-grid" style={{ marginBottom: 48 }}>
                {suggestions.map((p) => (
                  <Link
                    key={p.id}
                    href={`/product/${p.id}`}
                    onClick={onClose}
                    style={{ display: "flex", gap: 14, alignItems: "center" }}
                  >
                    <span
                      style={{
                        position: "relative",
                        width: 56,
                        aspectRatio: "4 / 5",
                        background: "var(--surface)",
                        flexShrink: 0,
                      }}
                    >
                      {p.image && (
                        <Image src={p.image} alt="" fill sizes="56px" style={{ objectFit: "cover" }} />
                      )}
                    </span>
                    <span>
                      <span style={{ display: "block", fontSize: 13.5, fontWeight: 500 }}>
                        {p.name}
                      </span>
                      <span style={{ display: "block", fontSize: 12, color: "var(--muted)" }}>
                        {p.subcategory} · {formatPrice(p.price)}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
              <button type="button" className="text-link" onClick={() => commitSearch(query)}>
                View all results for &ldquo;{query.trim()}&rdquo;
              </button>
            </>
          )}

          {query.trim().length < 2 && (
            <>
              {recent.length > 0 && (
                <>
                  <p className="search-label">Recent searches</p>
                  <div className="search-chips">
                    {recent.map((r) => (
                      <button
                        key={r}
                        type="button"
                        className="search-chip"
                        onClick={() => commitSearch(r)}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <p className="search-label">Popular right now</p>
              <div className="search-chips">
                {POPULAR.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="search-chip"
                    onClick={() => commitSearch(term)}
                  >
                    {term}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
