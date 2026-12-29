import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getProductById, getRelated } from "@/lib/api"
import ProductGallery, { MobileGallery } from "@/components/ProductGallery"
import BuyPanel from "@/components/BuyPanel"
import ProductGrid from "@/components/ProductGrid"

interface ProductPageProps {
  params: Promise<{ id: string }>
}

// Pre-render every product in the active catalogue; unknown ids -> real 404.
// (Products added to Supabase should also be mirrored in lib/generated-products.ts
// until the catalogue is fully database-driven.)
export async function generateStaticParams() {
  const { PRODUCTS } = await import("@/lib/catalogue")
  return PRODUCTS.map((p) => ({ id: p.id }))
}

export const dynamicParams = false

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { id } = await params
  const product = await getProductById(id)
  if (!product) return { title: "Product not found" }
  return {
    title: product.name,
    description: product.description,
    alternates: {
      canonical: `/product/${id}`,
    },
    openGraph: {
      title: `${product.name} | VELOUR`,
      description: product.description,
      images: [{ url: product.images[0], alt: product.name }],
    },
  }
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params
  const product = await getProductById(id)
  if (!product) notFound()

  const related = await getRelated(product.id, 4)

  return (
    <>
      <div className="pdp">
        <div className="pdp__gallery">
          {/* Mobile swipe gallery */}
          <MobileGallery product={product} />
          {/* Desktop thumbnail gallery */}
          <ProductGallery product={product} />
        </div>

        <div className="pdp__info">
          <nav className="breadcrumb" aria-label="Breadcrumb" style={{ marginBottom: 18 }}>
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href={`/${product.category}`}>
              {product.category === "women" ? "Women" : "Men"}
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{product.name}</span>
          </nav>
          <BuyPanel product={product} />
        </div>
      </div>

      {related.length > 0 && (
        <section className="related section" aria-labelledby="related-title">
          <div className="container">
            <p className="eyebrow">Complete the look</p>
            <h2 id="related-title" className="section-title" style={{ marginBottom: 40 }}>
              YOU MAY ALSO LIKE
            </h2>
            <ProductGrid products={related} />
          </div>
        </section>
      )}
    </>
  )
}
