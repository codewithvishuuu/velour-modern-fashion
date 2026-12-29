"use client"

import { useState } from "react"
import type { Product } from "@/lib/data"
import { useCart } from "@/lib/store"
import { formatPrice } from "@/lib/format"
import { useToast } from "./Toast"
import { MinusIcon, PlusIcon, ReturnIcon, TruckIcon, ChevronDownIcon } from "./Icons"

export default function BuyPanel({ product }: { product: Product }) {
  const [size, setSize] = useState<string | null>(null)
  const [sizeError, setSizeError] = useState(false)
  const [qty, setQty] = useState(1)
  const { add } = useCart()
  const { toast } = useToast()

  const onSale =
    typeof product.compareAtPrice === "number" && product.compareAtPrice > product.price
  const savePct = onSale
    ? Math.round((1 - product.price / product.compareAtPrice!) * 100)
    : 0

  function handleAdd() {
    if (!size) {
      setSizeError(true)
      toast("Please select a size", "error")
      return
    }
    add(product.id, size, qty)
    toast("Added to your bag")
  }

  return (
    <div>
      <p className="pdp__cat">
        {product.category === "women" ? "Women" : "Men"} · {product.subcategory}
        {product.isNew ? " · New" : ""}
      </p>
      <h1 className="pdp__name">{product.name}</h1>
      <div className="pdp__price-row">
        <span className="pdp__price">{formatPrice(product.price)}</span>
        {onSale && (
          <>
            <span className="pdp__compare">{formatPrice(product.compareAtPrice!)}</span>
            <span className="pdp__save">Save {savePct}%</span>
          </>
        )}
      </div>
      <p className="pdp__desc">{product.description}</p>

      <div className="option-block">
        <div className="option-block__head">
          <span id="size-label">Select Size</span>
          <span style={{ color: "var(--muted)", fontWeight: 400 }}>Size guide</span>
        </div>
        <div className="size-grid" role="radiogroup" aria-labelledby="size-label">
          {product.sizes.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={size === s}
              className={`size-btn${size === s ? " size-btn--active" : ""}`}
              onClick={() => {
                setSize(s)
                setSizeError(false)
              }}
            >
              {s}
            </button>
          ))}
        </div>
        {sizeError && (
          <p className="size-error" role="alert">
            Please select a size before adding to your bag.
          </p>
        )}
      </div>

      <div className="option-block">
        <div className="option-block__head">
          <span>Quantity</span>
        </div>
        <div className="qty-stepper" aria-label="Quantity">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            aria-label="Decrease quantity"
          >
            <MinusIcon size={14} />
          </button>
          <span aria-live="polite">{qty}</span>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(9, q + 1))}
            aria-label="Increase quantity"
          >
            <PlusIcon size={14} />
          </button>
        </div>
      </div>

      <div className="pdp__actions">
        <button type="button" className="btn btn--dark btn--full" onClick={handleAdd}>
          <span>Add to Bag</span>
        </button>
      </div>

      <div className="pdp__meta-list">
        <details className="pdp__meta-item">
          <summary className="pdp__meta-summary">
            Shipping &amp; Delivery <ChevronDownIcon size={14} />
          </summary>
          <div className="pdp__meta-body">
            <TruckIcon size={16} />{" "}
            Complimentary worldwide shipping on orders over $75. Standard delivery 3–5
            business days; express options available at checkout.
          </div>
        </details>
        <details className="pdp__meta-item">
          <summary className="pdp__meta-summary">
            Returns &amp; Exchanges <ChevronDownIcon size={14} />
          </summary>
          <div className="pdp__meta-body">
            <ReturnIcon size={16} /> Free returns within 30 days. Items must be unworn
            with original tags attached. Refunds are processed within 5 business days.
          </div>
        </details>
        <details className="pdp__meta-item">
          <summary className="pdp__meta-summary">
            Details &amp; Care <ChevronDownIcon size={14} />
          </summary>
          <div className="pdp__meta-body">{product.description}</div>
        </details>
      </div>
    </div>
  )
}
