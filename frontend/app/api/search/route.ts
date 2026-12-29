import { NextResponse } from "next/server"
import { getProducts } from "@/lib/api"

// Mock search endpoint backed by lib/api (the backend integration seam).
// Replace with a real API call when a backend is connected.

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const q = searchParams.get("q") ?? ""
  if (!q.trim()) return NextResponse.json({ products: [] })

  const products = await getProducts({ query: q, limit: 8 })
  return NextResponse.json({
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      subcategory: p.subcategory,
      price: p.price,
      image: p.images[0],
    })),
  })
}
