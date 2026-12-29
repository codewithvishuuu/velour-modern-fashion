import ProductCard from "./ProductCard"
import type { Product } from "@/lib/data"

interface ProductGridProps {
  products: Product[]
  priorityCount?: number
}

export default function ProductGrid({
  products,
  priorityCount = 0,
}: ProductGridProps) {
  return (
    <div className="product-grid">
      {products.map((product, i) => (
        <ProductCard key={`${product.id}-${i}`} product={product} priority={i < priorityCount} />
      ))}
    </div>
  )
}
