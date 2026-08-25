import type { Metadata } from "next"
import Link from "next/link"
import { getProducts } from "@/lib/api"
import ProductGrid from "@/components/ProductGrid"

export const metadata: Metadata = {
  title: "Search",
  description: "Search the VELOUR collection.",
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const raw = Array.isArray(params.q) ? params.q[0] : params.q
  const q = (raw ?? "").trim()
  const products = q ? await getProducts({ query: q }) : []

  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Search</span>
        </nav>
        <h1 className="listing-title">
          {q ? (
            <>
              RESULTS FOR &ldquo;{q}&rdquo;
            </>
          ) : (
            "SEARCH"
          )}
        </h1>
        {q && (
          <p className="cart-count-note" style={{ marginTop: 14 }} aria-live="polite">
            {products.length} {products.length === 1 ? "piece" : "pieces"} found
          </p>
        )}
        {!q && (
          <p className="listing-desc">
            Search by product name, category or fabric — try &ldquo;wool coat&rdquo; or
            &ldquo;denim&rdquo;.
          </p>
        )}

        <div className="listing-body" style={{ paddingTop: 40 }}>
          {q && products.length === 0 ? (
            <div className="empty-state">
              <h3>NO RESULTS FOUND</h3>
              <p>We couldn&rsquo;t find anything matching &ldquo;{q}&rdquo;. Try a different term.</p>
              <Link href="/women" className="btn btn--dark">
                <span>Browse Women</span>
              </Link>
              <Link href="/men" className="btn btn--outline" style={{ marginLeft: 12 }}>
                <span>Browse Men</span>
              </Link>
            </div>
          ) : products.length > 0 ? (
            <ProductGrid products={products} priorityCount={4} />
          ) : null}
        </div>
      </div>
    </div>
  )
}
