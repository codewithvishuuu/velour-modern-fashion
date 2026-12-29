"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect } from "react"
import { FREE_SHIPPING_THRESHOLD, useCart } from "@/lib/store"
import { formatPrice } from "@/lib/format"
import { CloseIcon, MinusIcon, PlusIcon } from "./Icons"

export default function CartDrawer({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { lines, subtotal, count, updateQty, remove, hydrated } = useCart()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal)
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)

  return (
    <>
      <div
        className={`drawer-overlay${open ? " drawer-overlay--open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`cart-drawer${open ? " cart-drawer--open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag"
        aria-hidden={!open}
      >
        <div className="cart-drawer__head">
          <h2>
            Your Bag{" "}
            <span style={{ fontSize: 14, color: "var(--muted)" }}>
              {hydrated ? `(${count})` : ""}
            </span>
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close bag">
            <CloseIcon size={18} />
          </button>
        </div>

        {hydrated && lines.length === 0 ? (
          <div className="cart-drawer__empty">
            <h3>YOUR BAG IS EMPTY</h3>
            <p>Fill it with pieces you will wear on repeat.</p>
            <Link href="/women" className="btn btn--dark" onClick={onClose}>
              <span>Shop Women</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="cart-drawer__body cart-lines">
              {lines.map((line) => (
                <div className="cart-line" key={`${line.productId}-${line.size}`} style={{ gridTemplateColumns: "72px 1fr auto" }}>
                  <Link href={`/product/${line.productId}`} onClick={onClose} className="cart-line__img" style={{ width: 72 }}>
                    <Image
                      src={line.product.images[0]}
                      alt={line.product.name}
                      width={144}
                      height={180}
                      sizes="72px"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </Link>
                  <div>
                    <Link href={`/product/${line.productId}`} onClick={onClose} className="cart-line__name">
                      {line.product.name}
                    </Link>
                    <p className="cart-line__attr">Size {line.size}</p>
                    <div className="cart-line__controls">
                      <span className="qty-stepper cart-line__qty">
                        <button
                          type="button"
                          onClick={() => updateQty(line.productId, line.size, line.qty - 1)}
                          disabled={line.qty <= 1}
                          aria-label={`Decrease quantity of ${line.product.name}`}
                        >
                          <MinusIcon size={12} />
                        </button>
                        <span aria-live="polite">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.productId, line.size, line.qty + 1)}
                          aria-label={`Increase quantity of ${line.product.name}`}
                        >
                          <PlusIcon size={12} />
                        </button>
                      </span>
                      <button
                        type="button"
                        className="cart-line__remove"
                        onClick={() => remove(line.productId, line.size)}
                        aria-label={`Remove ${line.product.name} from bag`}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <p className="cart-line__price">{formatPrice(line.lineTotal)}</p>
                </div>
              ))}
            </div>

            <div className="cart-drawer__foot">
              <div className="shipping-meter" style={{ margin: "0 0 16px", padding: "14px 16px" }}>
                <p>
                  {remaining > 0 ? (
                    <>
                      You&rsquo;re <strong>{formatPrice(remaining)}</strong> away from complimentary
                      shipping.
                    </>
                  ) : (
                    <>You&rsquo;ve unlocked complimentary shipping.</>
                  )}
                </p>
                <div className="shipping-bar">
                  <span style={{ width: `${progress}%` }} />
                </div>
              </div>
              <div className="cart-drawer__subtotal">
                <span>Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <Link href="/checkout" className="btn btn--dark btn--full" onClick={onClose}>
                <span>Checkout</span>
              </Link>
              <div className="cart-drawer__links">
                <Link
                  href="/cart"
                  className="text-link"
                  style={{ justifyContent: "center" }}
                  onClick={onClose}
                >
                  View Bag
                </Link>
              </div>
            </div>
          </>
        )}
      </aside>
    </>
  )
}
