"use client"

import Image from "next/image"
import Link from "next/link"
import { FREE_SHIPPING_THRESHOLD, useCart } from "@/lib/store"
import { formatPrice } from "@/lib/format"
import { MinusIcon, PlusIcon, ArrowRightIcon } from "@/components/Icons"

export default function CartPage() {
  const { lines, subtotal, count, updateQty, remove, clear, hydrated } = useCart()

  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : 8
  const total = subtotal + shipping
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal)
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)

  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Bag</span>
        </nav>

        <h1 className="cart-title">YOUR BAG</h1>
        {hydrated && lines.length > 0 && (
          <p className="cart-count-note">
            {count} {count === 1 ? "item" : "items"}
          </p>
        )}

        {!hydrated ? (
          // Hydrating — avoid flashing the empty state.
          <div style={{ marginTop: 40 }}>
            <div className="skeleton" style={{ height: 120 }} />
          </div>
        ) : lines.length === 0 ? (
          <div className="empty-state">
            <h3>YOUR BAG IS EMPTY</h3>
            <p>Beautiful things take up little space. Start with a piece you&rsquo;ll wear on repeat.</p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
              <Link href="/women" className="btn btn--dark">
                <span>Continue Shopping</span>
              </Link>
              <Link href="/men" className="btn btn--outline">
                <span>Shop Men</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="cart-layout" style={{ marginTop: 36 }}>
            <div>
              <div className="shipping-meter">
                <p aria-live="polite">
                  {remaining > 0 ? (
                    <>
                      You&rsquo;re{" "}
                      <strong>{formatPrice(remaining)}</strong> away from complimentary
                      shipping.
                    </>
                  ) : (
                    <>
                      You&rsquo;ve unlocked <strong>complimentary shipping</strong>.
                    </>
                  )}
                </p>
                <div
                  className="shipping-bar"
                  role="progressbar"
                  aria-valuenow={Math.round(progress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div className="cart-lines">
                {lines.map((line) => (
                  <div key={`${line.productId}-${line.size}`} className="cart-line">
                    <Link href={`/product/${line.productId}`} className="cart-line__img">
                      <Image
                        src={line.product.images[0]}
                        alt={line.product.name}
                        width={192}
                        height={240}
                        sizes="96px"
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    </Link>
                    <div>
                      <Link href={`/product/${line.productId}`} className="cart-line__name link-line">
                        {line.product.name}
                      </Link>
                      <p className="cart-line__attr">
                        Size {line.size} · {line.product.subcategory}
                      </p>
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
                          <span>{line.qty}</span>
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
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <p className="cart-line__price">{formatPrice(line.lineTotal)}</p>
                  </div>
                ))}
              </div>

              <button
                type="button"
                className="cart-line__remove"
                style={{ marginTop: 20 }}
                onClick={clear}
              >
                Clear bag
              </button>
            </div>

            <aside className="summary" aria-label="Order summary">
              <h3>Summary</h3>
              <div className="summary-row">
                <span>Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="summary-row">
                <span>Shipping</span>
                <span className={shipping === 0 ? "free-tag" : undefined}>
                  {shipping === 0 ? "Complimentary" : formatPrice(shipping)}
                </span>
              </div>
              <div className="summary-row summary-row--total">
                <span>Total</span>
                <span>{formatPrice(total)}</span>
              </div>
              <Link href="/checkout" className="btn btn--dark btn--full">
                <span>Proceed to Checkout</span> <ArrowRightIcon size={14} />
              </Link>
              <p className="summary__note">Taxes calculated at checkout · Free returns within 30 days</p>
            </aside>
          </div>
        )}
      </div>
    </div>
  )
}
