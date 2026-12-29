"use client"

import Image from "next/image"
import { useState } from "react"
import type { Product } from "@/lib/data"

export default function ProductGallery({ product }: { product: Product }) {
  const [active, setActive] = useState(0)
  const images = product.images.filter(Boolean)

  return (
    <div className="pdp__gallery-inner">
      {/* Desktop: thumbnail rail + main image */}
      <div className="gallery-thumbs" role="tablist" aria-label="Product images">
        {images.map((src, i) => (
          <button
            key={`thumb-${i}`}
            type="button"
            role="tab"
            aria-selected={active === i}
            aria-label={`View image ${i + 1} of ${product.name}`}
            className={`gallery-thumb${active === i ? " gallery-thumb--active" : ""}`}
            onClick={() => setActive(i)}
          >
            <Image
              src={src}
              alt=""
              fill
              sizes="76px"
              style={{ objectFit: "cover" }}
            />
          </button>
        ))}
      </div>
      <div className="gallery-main">
        {images.map((src, i) => (
          <Image
            key={`main-${i}`}
            src={src}
            alt={`${product.name} — view ${i + 1}`}
            fill
            priority={i === 0}
            loading={i === 0 ? undefined : "lazy"}
            sizes="(min-width: 1024px) 45vw, 100vw"
            quality={85}
            style={{
              objectFit: "cover",
              opacity: active === i ? 1 : 0,
              transition: "opacity 0.45s var(--ease)",
            }}
          />
        ))}
      </div>
    </div>
  )
}

/**
 * Mobile: horizontal swipe strip with snap points.
 * Rendered separately to give touch users native swipe behavior.
 */
export function MobileGallery({ product }: { product: Product }) {
  const [current, setCurrent] = useState(0)
  const images = product.images.filter(Boolean)

  return (
    <div className="mobile-gallery" aria-hidden="false">
      <div
        className="mobile-gallery__strip"
        onScroll={(e) => {
          const el = e.currentTarget
          setCurrent(Math.round(el.scrollLeft / el.clientWidth))
        }}
      >
        {images.map((src, i) => (
          <div key={`m-${i}`} className="mobile-gallery__slide">
            <Image
              src={src}
              alt={`${product.name} — view ${i + 1}`}
              fill
              priority={i === 0}
              sizes="100vw"
              quality={80}
              style={{ objectFit: "cover" }}
            />
          </div>
        ))}
      </div>
      <div className="mobile-gallery__dots" aria-hidden="true">
        {images.map((_, i) => (
          <span key={`d-${i}`} className={i === current ? "dot dot--active" : "dot"} />
        ))}
      </div>
    </div>
  )
}
