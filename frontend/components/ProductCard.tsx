"use client"

import Image from "next/image"
import Link from "next/link"
import { useState } from "react"
import { useCart } from "@/lib/store"
import { useToast } from "./Toast"
import { formatPrice } from "@/lib/format"
import type { Product } from "@/lib/data"
import { HeartIcon } from "./Icons"
import { useWishlist } from "@/lib/store"

interface ProductCardProps {
  product: Product
  priority?: boolean
  sizes?: string
}

export default function ProductCard({
  product,
  priority = false,
  sizes = "(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw",
}: ProductCardProps) {
  const [imgError, setImgError] = useState<[boolean, boolean]>([false, false])
  const { add } = useCart()
  const { toast } = useToast()
  const wishlist = useWishlist()

  const wished = wishlist.has(product.id)
  const onSale =
    typeof product.compareAtPrice === "number" && product.compareAtPrice > product.price

  function quickAdd() {
    const size = product.sizes.includes("M")
      ? "M"
      : product.sizes[Math.floor(product.sizes.length / 2)]
    add(product.id, size, 1)
    toast("Added to your bag")
  }

  function toggleWish() {
    const added = wishlist.toggle(product.id)
    toast(added ? "Saved to wishlist" : "Removed from wishlist", added ? "success" : "info")
  }

  return (
    <article className="product-card">
      <div className="pcard__media">
        <div className="pcard__badges">
          {product.isNew && <span className="badge">New</span>}
          {onSale && <span className="badge badge--sale">Sale</span>}
        </div>
        <button
          type="button"
          className="pcard__wish"
          aria-label={
            wished ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`
          }
          aria-pressed={wished}
          onClick={toggleWish}
        >
          <HeartIcon size={18} filled={wished} />
        </button>
        <Link
          href={`/product/${product.id}`}
          aria-label={`View ${product.name}`}
          className="visually-hidden-link"
          style={{ position: "absolute", inset: 0, zIndex: 1 }}
          tabIndex={-1}
          aria-hidden="true"
        />
        {!imgError[0] ? (
          <Image
            src={product.images[0]}
            alt={`${product.name} — main`}
            fill
            priority={priority}
            loading={priority ? undefined : "lazy"}
            sizes={sizes}
            className="pcard__img pcard__img--main"
            onError={() => setImgError(([a]) => [true, a])}
          />
        ) : (
          <div className="img-fallback" role="img" aria-label={product.name} />
        )}
        {!imgError[1] && !imgError[0] && (
          <Image
            src={product.images[1]}
            alt=""
            fill
            loading="lazy"
            sizes={sizes}
            className="pcard__img pcard__img--alt"
            onError={() => setImgError(([, b]) => [b, true])}
          />
        )}

        <button type="button" className="pcard__quickadd" onClick={quickAdd}>
          Quick Add{product.sizes.includes("M") ? " · M" : ""}
        </button>
      </div>

      <div className="pcard__info">
        <h3 className="pcard__name">
          <Link href={`/product/${product.id}`} className="link-line">
            {product.name}
          </Link>
        </h3>
        <p className="pcard__cat">{product.subcategory}</p>
        <p className="pcard__price-row">
          <span>{formatPrice(product.price)}</span>
          {onSale && (
            <span className="pcard__compare">{formatPrice(product.compareAtPrice!)}</span>
          )}
        </p>
      </div>
    </article>
  )
}
