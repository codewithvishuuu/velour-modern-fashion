import Image from "next/image"
import Link from "next/link"
import EditorialImage from "@/components/EditorialImage"
import Hero from "@/components/Hero"
import ScrollReveal from "@/components/ScrollReveal"
import Newsletter from "@/components/Newsletter"
import { ArrowRightIcon } from "@/components/Icons"
import type { Metadata } from "next"

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
}

export default async function HomePage() {
  return (
    <>
      <Hero />

      {/* Category editorial */}
      <section className="section section--flush-b" aria-labelledby="collections-title">
        <div className="container">
          <ScrollReveal className="section-head">
            <span className="eyebrow">The Collections</span>
            <h2 id="collections-title" className="section-title">
              Two wardrobes, one philosophy
            </h2>
          </ScrollReveal>
        </div>
        <ScrollReveal variant="fade">
          <div className="duo">
            <Link href="/women" className="duo-panel">
              <Image
                src="/images/editorial/women-collection.jpg"
                alt="Women's collection — tailored coat in evening light"
                fill
                sizes="(max-width: 767px) 100vw, 50vw"
                style={{ objectFit: "cover" }}
              />
              <div className="duo__caption">
                <p className="duo__label">Women</p>
                <span className="duo__cta">
                  Explore Collection <ArrowRightIcon size={14} />
                </span>
              </div>
            </Link>
            <Link href="/men" className="duo-panel">
              <Image
                src="/images/editorial/men-collection.jpg"
                alt="Men's collection — tailored blazer portrait"
                fill
                sizes="(max-width: 767px) 100vw, 50vw"
                style={{ objectFit: "cover" }}
              />
              <div className="duo__caption">
                <p className="duo__label">Men</p>
                <span className="duo__cta">
                  Explore Collection <ArrowRightIcon size={14} />
                </span>
              </div>
            </Link>
          </div>
        </ScrollReveal>
      </section>

      {/* The New Season — full-width campaign */}
      <ScrollReveal variant="fade">
        <section className="campaign" aria-labelledby="new-season-title">
          <div className="campaign__media">
            <EditorialImage
              src="/images/editorial/new-season.jpg"
              alt="The New Season campaign — autumn collection in low evening light"
              priority
            />
          </div>
          <div className="campaign__content">
            <p className="eyebrow" style={{ color: "rgba(255,255,255,0.75)" }}>
              Autumn / Winter
            </p>
            <h2 id="new-season-title" className="promo__title">
              THE NEW SEASON
            </h2>
            <p className="promo__sub">First arrivals from the autumn atelier</p>
            <Link href="/women?sub=new-arrivals" className="btn btn--light">
              <span>Shop New Arrivals</span>
            </Link>
          </div>
        </section>
      </ScrollReveal>

      {/* The Women's Edit — image and CTA share one navigation target */}
      <section className="edit-split" aria-labelledby="womens-edit-title">
        <Link href="/women" className="edit-split__link">
          <div className="edit-split__inner">
            <div className="edit-split__media">
              <EditorialImage
                src="/images/editorial/womens-edit.jpg"
                alt="The Women's Edit — sculpted tailoring and soft knits"
                sizes="(max-width: 767px) 100vw, 50vw"
              />
            </div>
            <ScrollReveal className="edit-split__text">
              <span className="eyebrow">The Women&rsquo;s Edit</span>
              <h2 id="womens-edit-title" className="edit-split__heading">
                Soft structure,<br />quiet power
              </h2>
              <p className="edit-split__copy">
                Coats that hold their line, knits that soften the silhouette. The
                season&rsquo;s women&rsquo;s pieces are built to move between rooms without
                raising their voice.
              </p>
              <span className="btn btn--dark">
                <span>Shop Women</span>
              </span>
            </ScrollReveal>
          </div>
        </Link>
      </section>

      {/* The Men's Edit — image and CTA share one navigation target.
          Flipped on tablet+ so consecutive editorial sections alternate. */}
      <section className="edit-split edit-split--flip" aria-labelledby="mens-edit-title">
        <Link href="/men" className="edit-split__link">
          <div className="edit-split__inner">
            <div className="edit-split__media">
              <EditorialImage
                src="/images/editorial/mens-edit.jpg"
                alt="The Men's Edit — precise outerwear and refined essentials"
                sizes="(max-width: 767px) 100vw, 50vw"
              />
            </div>
            <ScrollReveal className="edit-split__text">
              <span className="eyebrow">The Men&rsquo;s Edit</span>
              <h2 id="mens-edit-title" className="edit-split__heading">
                Precisely made,<br />easily worn
              </h2>
              <p className="edit-split__copy">
                Outerwear with an exact shoulder, shirting with honest weight.
                Menswear reduced to what works &mdash; and made to last well past the
                season.
              </p>
              <span className="btn btn--dark">
                <span>Shop Men</span>
              </span>
            </ScrollReveal>
          </div>
        </Link>
      </section>

      {/* The VELOUR Standard */}
      <section className="standard" aria-label="The VELOUR standard">
        <div className="standard__grid">
          <ScrollReveal className="standard__col">
            <h3 className="standard__title">Considered design</h3>
            <p className="standard__body">
              Every piece begins as a pattern on paper — proportioned, tested
              and refined before a single metre of cloth is cut.
            </p>
          </ScrollReveal>
          <ScrollReveal className="standard__col">
            <h3 className="standard__title">Honest materials</h3>
            <p className="standard__body">
              Wool, cotton, silk and linen from mills we know by name. Nothing
              synthetic pretending to be something it isn&rsquo;t.
            </p>
          </ScrollReveal>
          <ScrollReveal className="standard__col">
            <h3 className="standard__title">Made to last</h3>
            <p className="standard__body">
              Repairs, advice and spare buttons for the life of the garment —
              because a wardrobe should outlast the season it arrived in.
            </p>
          </ScrollReveal>
        </div>
      </section>

      {/* Sale promo */}
      <ScrollReveal variant="fade">
        <section
          className="promo promo--image promo--campaign"
          aria-label="Winter sale"
        >
          <div className="promo__bg">
            <Image
              src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=2000&q=80"
              alt=""
              fill
              sizes="100vw"
              style={{ objectFit: "cover" }}
            />
          </div>
          <div className="promo__content">
            <p className="eyebrow" style={{ color: "rgba(255,255,255,0.75)" }}>
              Limited time
            </p>
            <h2 className="promo__title">WINTER SALE</h2>
            <p className="promo__sub">Up to 40% off selected styles</p>
            <Link href="/women?sub=outerwear&sort=price-low" className="btn btn--light">
              <span>Shop the Sale</span>
            </Link>
          </div>
        </section>
      </ScrollReveal>

      {/* Brand story */}
      <section className="story" aria-labelledby="story-title">
        <div className="story__media">
          <Image
            src="https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1400&q=80"
            alt="VELOUR atelier — cream knitwear detail"
            width={1400}
            height={2096}
            sizes="(max-width: 899px) 100vw, 50vw"
            style={{ width: "100%", height: "auto" }}
          />
        </div>
        <ScrollReveal className="story__text">
          <span className="eyebrow">Our philosophy</span>
          <h2 id="story-title" className="story__quote">
            Designed for the everyday
          </h2>
          <p className="story__body">
            VELOUR exists between occasions — the mornings, the meetings, the long way
            home. We design pieces that hold their shape and their relevance season
            after season: honest fabrics, precise cuts, nothing you have to think
            twice about.
          </p>
          <Link href="/about" className="btn btn--dark">
            <span>Discover VELOUR</span>
          </Link>
        </ScrollReveal>
      </section>

      {/* Shipping strip */}
      <section className="strip-promo" aria-label="Shipping offer">
        <h3>Complimentary shipping</h3>
        <p>On all orders over $75 — worldwide</p>
      </section>

      <Newsletter />
    </>
  )
}
