import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import ScrollReveal from "@/components/ScrollReveal"

export const metadata: Metadata = {
  title: "About",
  alternates: {
    canonical: "/about",
  },
  description:
    "VELOUR is a contemporary fashion label designing premium essentials for the everyday — honest fabrics, precise cuts, lasting silhouettes.",
}

export default function AboutPage() {
  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
        <ScrollReveal className="prose-page">
          <span className="eyebrow">The Label</span>
          <h1 style={{ marginTop: 12 }}>CONSIDERED CLOTHING, WORN WITHOUT THOUGHT</h1>
          <p className="lede">
            VELOUR was founded on a simple conviction: that the clothes you reach for
            every day deserve the most design attention, not the least.
          </p>
          <div className="prose-body">
            <p>
              We design for the in-between hours — mornings that start early, meetings
              that run late, weekends that don&rsquo;t ask permission. Our collections
              are deliberately compact: fewer pieces, considered more deeply. Each one
              is prototyped, worn and refined until it earns a permanent place in a
              wardrobe.
            </p>
            <p>
              Fabric comes first. We source mills with long histories and longer
              memories — Italian wools, Japanese twills, European linens — and we pay
              for quality where the hand can feel it. Construction follows: clean
              seams, honest finishes and fits developed on real bodies across real
              sizes.
            </p>
            <h2>Accessible by design</h2>
            <p>
              Premium shouldn&rsquo;t mean untouchable. We keep our margins lean, our
              marketing quiet and our logistics direct so that considered clothing
              stays within reach. Affordable-premium is not a compromise — it&rsquo;s
              the entire point.
            </p>
            <h2>Made to last, meant to be worn</h2>
            <p>
              The most sustainable garment is the one you keep. We design silhouettes
              that outlast seasons and publish care guidance that helps them do it.
              Repair advice, spare buttons and honest fabric content come standard,
              because longevity is a shared project between us and the people who wear
              our name.
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal variant="fade" className="story__media">
          <Image
            src="https://images.unsplash.com/photo-1485968579580-b6d095142e6e?auto=format&fit=crop&w=1600&q=80"
            alt="Minimal studio composition of VELOUR garments"
            width={1600}
            height={900}
            sizes="(max-width: 767px) 100vw, 1200px"
            style={{ width: "100%", height: "auto", objectFit: "cover", marginTop: "clamp(40px, 6vw, 72px)" }}
          />
        </ScrollReveal>

        <div style={{ marginTop: 48 }}>
          <Link href="/women" className="btn btn--dark">
            <span>Shop the Collection</span>
          </Link>
        </div>
      </div>
    </div>
  )
}

