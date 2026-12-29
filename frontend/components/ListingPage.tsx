import Link from "next/link"
import { Suspense } from "react"
import { getProducts, subcategoriesFor, type Category, type SortKey } from "@/lib/api"
import { CATEGORY_META } from "@/lib/data"
import ProductGrid from "./ProductGrid"
import SortSelect from "./SortSelect"

const SORTS: SortKey[] = ["featured", "price-low", "price-high", "newest"]

interface ListingPageProps {
  category: Category
  searchParams: Record<string, string | string[] | undefined>
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function ListingPage({ category, searchParams }: ListingPageProps) {
  const sub = first(searchParams.sub)
  const sortParam = first(searchParams.sort)
  const query = first(searchParams.query)

  const sort = SORTS.includes(sortParam as SortKey) ? (sortParam as SortKey) : "featured"

  const [products, allSubcategories] = await Promise.all([
    getProducts({ category, subcategory: sub, sort, query }),
    subcategoriesFor(category),
  ])

  const meta = CATEGORY_META[category]

  function hrefFor(nextSub?: string) {
    const params = new URLSearchParams()
    if (nextSub && nextSub.toLowerCase() !== "all") params.set("sub", nextSub)
    if (sort !== "featured") params.set("sort", sort)
    if (query) params.set("query", query)
    const qs = params.toString()
    return `/${category}${qs ? `?${qs}` : ""}`
  }

  return (
    <>
      <div className="listing-head">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{meta.title}</span>
          </nav>
          <h1 className="listing-title">{meta.title}</h1>
          <p className="listing-desc">{meta.description}</p>
          <p className="listing-count" aria-live="polite">
            {products.length} {products.length === 1 ? "piece" : "pieces"}
          </p>

          <div className="listing-toolbar">
            <nav className="filter-pills" aria-label={`Filter ${meta.title} by category`}>
              <Link
                href={hrefFor()}
                className={`pill${!sub ? " pill--active" : ""}`}
                aria-current={!sub ? "true" : undefined}
              >
                All
              </Link>
              {allSubcategories.map((s) => (
                <Link
                  key={s}
                  href={hrefFor(s)}
                  className={`pill${sub?.toLowerCase() === s.toLowerCase() ? " pill--active" : ""}`}
                  aria-current={
                    sub?.toLowerCase() === s.toLowerCase() ? "true" : undefined
                  }
                >
                  {s}
                </Link>
              ))}
            </nav>
            <Suspense fallback={null}>
              <SortSelect value={sort} />
            </Suspense>
          </div>
        </div>
      </div>

      <div className="listing-body">
        <div className="container">
          {products.length === 0 ? (
            <div className="empty-state">
              <h3>NOTHING HERE — YET</h3>
              <p>
                No pieces match this combination. Try another filter or explore the full
                collection.
              </p>
              <Link href={`/${category}`} className="btn btn--dark">
                <span>View Everything</span>
              </Link>
            </div>
          ) : (
            <ProductGrid products={products} priorityCount={4} />
          )}
        </div>
      </div>
    </>
  )
}
