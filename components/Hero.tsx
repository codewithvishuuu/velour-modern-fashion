"use client"

import Image from "next/image"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"

const SLIDES = [
  {
    src: "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=2000&q=80",
    alt: "Woman in a tailored coat walking through the city",
  },
  {
    src: "https://images.unsplash.com/photo-1469334031218-e382a71b716b?auto=format&fit=crop&w=2000&q=80",
    alt: "Editorial fashion portrait in warm evening light",
  },
  {
    src: "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=2000&q=80",
    alt: "Model wearing an autumn wool coat",
  },
]

/**
 * Cinematic hero with a slow crossfade slideshow.
 * (Video fallback would be a <video autoPlay muted loop playsInline> here.)
 */
export default function Hero() {
  const [active, setActive] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const next = useCallback(() => {
    setActive((i) => (i + 1) % SLIDES.length)
  }, [])

  useEffect(() => {
    timer.current = setInterval(next, 6500)
    return () => {
      if (timer.current) clearInterval(timer.current)
    }
  }, [next])

  return (
    <section className="hero" aria-label="Featured collection">
      {SLIDES.map((slide, i) => (
        <div
          key={slide.src}
          className={`hero__slide${i === active ? " hero__slide--active" : ""}`}
          aria-hidden={i !== active}
        >
          <Image
            src={slide.src}
            alt={slide.alt}
            fill
            priority={i === 0}
            loading={i === 0 ? undefined : "lazy"}
            quality={80}
            sizes="100vw"
            style={{ objectFit: "cover" }}
          />
        </div>
      ))}
      <div className="hero__scrim" />

      <div className="container hero__content">
        <div className="hero-enter" style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <p className="hero__eyebrow">Autumn — Winter Collection</p>
          <h1 className="hero__title">The new standard of everyday</h1>
          <p className="hero__sub">
            Modern silhouettes. Refined essentials. Designed for now.
          </p>
          <div className="hero__ctas">
            <Link href="/women" className="btn btn--light">
              <span>Shop Women</span>
            </Link>
            <Link href="/men" className="btn btn--light">
              <span>Shop Men</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="hero__scroll" aria-hidden="true">
        Scroll
        <span className="hero__scroll-line" />
      </div>

      {/* Slide indicators — manual navigation for the auto-advancing
          slideshow. Timing and crossfade behaviour are unchanged. */}
      <nav className="hero__dots" aria-label="Hero slides">
        {SLIDES.map((slide, i) => (
          <button
            key={slide.src}
            type="button"
            className="hero__dot"
            aria-label={`Go to slide ${i + 1}`}
            aria-current={i === active ? "true" : undefined}
            onClick={() => setActive(i)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </nav>
    </section>
  )
}
