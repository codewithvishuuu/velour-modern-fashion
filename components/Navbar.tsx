"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { BagIcon, MenuIcon, SearchIcon, UserIcon, CloseIcon } from "./Icons"
import { useCart } from "@/lib/store"
import { useAuth } from "@/lib/auth"
import SearchOverlay from "./SearchOverlay"
import CartDrawer from "./CartDrawer"
import BrandLogo from "./BrandLogo"

const NAV_LINKS = [
  { href: "/women", label: "Women" },
  { href: "/men", label: "Men" },
]

const DRAWER_LINKS = [
  { href: "/", label: "Home", note: "" },
  { href: "/women", label: "Women", note: "" },
  { href: "/men", label: "Men", note: "" },
  { href: "/women?sort=newest", label: "New Arrivals", note: "Just landed" },
  { href: "/women?sub=outerwear", label: "Sale", note: "Up to 40% off" },
  { href: "/login", label: "Account", note: "Sign in" },
]

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const pathname = usePathname()
  const { count, hydrated } = useCart()
  const { user, loading: authLoading } = useAuth()

  const overlayMode = pathname === "/" && !scrolled

  // Scroll state (rAF-throttled listener — cheap and reliable).
  useEffect(() => {
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        setScrolled(window.scrollY > 24)
        ticking = false
      })
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  // Close overlays on route change (UI sync with external router state).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearchOpen(false)
    setDrawerOpen(false)
    setCartOpen(false)
  }, [pathname])

  // Lock body scroll when the mobile drawer is open.
  useEffect(() => {
    document.body.classList.toggle("no-scroll", drawerOpen)
    return () => document.body.classList.remove("no-scroll")
  }, [drawerOpen])

  return (
    <>
      <header
        className={`navbar ${overlayMode ? "navbar--transparent" : "navbar--solid"}`}
      >
        <p className="announcement">Free worldwide shipping over $75</p>
        <nav className="navbar__inner" aria-label="Primary">
          <div className="navbar__left">
            <button
              type="button"
              className="icon-btn navbar__burger"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon size={20} />
            </button>
            <div className="navbar__links">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="link-line"
                  aria-current={pathname === link.href ? "page" : undefined}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          <Link href="/" className="navbar__logo" aria-label="VELOUR home">
            <BrandLogo />
          </Link>

          <div className="navbar__icons">
            <button
              type="button"
              className="icon-btn"
              aria-label="Open search"
              onClick={() => setSearchOpen(true)}
            >
              <SearchIcon size={19} />
            </button>
            <Link
              href={user ? "/profile" : "/login"}
              className="icon-btn"
              aria-label={user ? "Account — signed in" : "Account"}
            >
              <UserIcon size={19} />
              {user && !authLoading && (
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    top: 7,
                    right: 7,
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "var(--dark)",
                  }}
                />
              )}
            </Link>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Open bag${count > 0 ? ` (${count} items)` : ""}`}
              onClick={() => setCartOpen(true)}
            >
              <BagIcon size={19} />
              {hydrated && count > 0 && (
                <span key={count} className="cart-badge" aria-hidden="true">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile slide-in drawer */}
      <div
        className={`drawer-overlay${drawerOpen ? " drawer-overlay--open" : ""}`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={`drawer${drawerOpen ? " drawer--open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        aria-hidden={!drawerOpen}
      >
        <div className="drawer__head">
          <BrandLogo className="drawer__logo" />
          <button
            type="button"
            className="icon-btn"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
          >
            <CloseIcon size={20} />
          </button>
        </div>
        <nav className="drawer__nav" aria-label="Mobile">
          {DRAWER_LINKS.map((link) => {
            const href = link.label === "Account" && user ? "/profile" : link.href
            const note = link.label === "Account" ? (user ? "Signed in" : link.note) : link.note
            return (
              <Link key={`${link.label}-${href}`} href={href}>
                {link.label}
                {note && <small>{note}</small>}
              </Link>
            )
          })}
        </nav>
        <div className="drawer__foot">
          Free worldwide shipping over $75 · Returns within 30 days
        </div>
      </aside>

      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} />}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  )
}
