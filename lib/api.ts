// lib/api.ts - Product API backed by the Supabase products table.
// Preserves the original mock-API function signatures and behavior.
//
// Products are PUBLIC data (RLS: public read for anon + authenticated), so
// this module uses the anon-keyed public client - safe in both Server
// Components (SSG) and Client Components. Falls back to the committed local
// catalogue when Supabase is not configured or unreachable (offline builds).

import { getPublicSupabaseClient } from "./supabase/public"
import { PRODUCTS as LOCAL_PRODUCTS } from "./catalogue"
import type { Product } from "./data"
import { SUBCATEGORY_ORDER } from "./data"

export type Category = "women" | "men"
export type SortKey = "featured" | "price-low" | "price-high" | "newest"

export interface ProductQuery {
  category?: Category
  subcategory?: string
  sort?: SortKey
  query?: string
  limit?: number
}

interface ProductRow {
  id: string
  name: string
  category: string
  subcategory: string | null
  price: string | number
  compare_at_price: string | number | null
  description: string | null
  sizes: string[]
  images: { primary?: string; hover?: string } | null
  featured: boolean
  is_new: boolean
  trending: boolean
}

function mapRow(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    category: row.category === "men" ? "men" : "women",
    subcategory: row.subcategory ?? "",
    price: Number(row.price),
    compareAtPrice:
      row.compare_at_price !== null && row.compare_at_price !== undefined
        ? Number(row.compare_at_price)
        : undefined,
    description: row.description ?? "",
    sizes: Array.isArray(row.sizes) ? row.sizes : [],
    images: [row.images?.primary ?? "", row.images?.hover ?? ""] as [string, string],
    featured: row.featured,
    isNew: row.is_new,
    trending: row.trending,
  }
}

function matchesQuery(product: Product, q: string): boolean {
  const haystack = [
    product.name,
    product.category,
    product.subcategory,
    product.description,
  ]
    .join(" ")
    .toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term))
}

function sortProducts(products: Product[], sort: SortKey = "featured"): Product[] {
  const sorted = [...products]
  switch (sort) {
    case "price-low":
      sorted.sort((a, b) => a.price - b.price)
      break
    case "price-high":
      sorted.sort((a, b) => b.price - a.price)
      break
    case "newest":
      sorted.sort((a, b) => Number(b.isNew) - Number(a.isNew))
      break
    case "featured":
    default:
      sorted.sort(
        (a, b) =>
          Number(b.featured) - Number(a.featured) ||
          Number(b.isNew) - Number(a.isNew),
      )
      break
  }
  return sorted
}

async function fetchAllProducts(): Promise<Product[]> {
  const client = getPublicSupabaseClient()
  if (!client) return LOCAL_PRODUCTS
  try {
    const { data, error } = await client
      .from("products")
      .select("*")
      .order("created_at", { ascending: true })
    if (error) throw error
    return data && data.length > 0 ? data.map((row) => mapRow(row as ProductRow)) : LOCAL_PRODUCTS
  } catch (err) {
    console.warn(
      "[velour] Supabase product read failed; using local catalogue:",
      err instanceof Error ? err.message : String(err),
    )
    return LOCAL_PRODUCTS
  }
}

/** Fetch a filtered / sorted / searched list of products. */
export async function getProducts({
  category,
  subcategory,
  sort,
  query,
  limit,
}: ProductQuery = {}): Promise<Product[]> {
  let result = await fetchAllProducts()
  if (category) result = result.filter((p) => p.category === category)
  if (subcategory && subcategory.toLowerCase() !== "all") {
    result = result.filter(
      (p) => p.subcategory.toLowerCase() === subcategory.toLowerCase(),
    )
  }
  if (query && query.trim()) result = result.filter((p) => matchesQuery(p, query))
  const sorted = sortProducts(result, sort)
  return limit ? sorted.slice(0, limit) : sorted
}

export async function getProductById(id: string): Promise<Product | undefined> {
  const products = await fetchAllProducts()
  return products.find((p) => p.id === id)
}

/** Fetch multiple products by id (used to re-read authoritative prices). */
export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return []
  const wanted = new Set(ids)
  const products = await fetchAllProducts()
  return products.filter((p) => wanted.has(p.id))
}

export async function getFeatured(limit?: number): Promise<Product[]> {
  const featured = sortProducts(
    (await fetchAllProducts()).filter((p) => p.featured),
  )
  return limit ? featured.slice(0, limit) : featured
}

export async function getNewArrivals(limit?: number): Promise<Product[]> {
  const fresh = sortProducts(
    (await fetchAllProducts()).filter((p) => p.isNew),
    "newest",
  )
  return limit ? fresh.slice(0, limit) : fresh
}

export async function getTrending(limit?: number): Promise<Product[]> {
  const trending = sortProducts(
    (await fetchAllProducts()).filter((p) => p.trending),
    "featured",
  )
  return limit ? trending.slice(0, limit) : trending
}

export async function getRelated(id: string, limit = 4): Promise<Product[]> {
  const product = await getProductById(id)
  if (!product) return []
  const all = await fetchAllProducts()
  const related = all.filter((p) => p.id !== id)
  const sameCategory = related.filter((p) => p.category === product.category)
  const others = related.filter((p) => p.category !== product.category)
  return [...sameCategory, ...others].slice(0, limit)
}

export async function subcategoriesFor(category: Category): Promise<string[]> {
  const all = await fetchAllProducts()
  const present = new Set(
    all
      .filter((p) => p.category === category && p.subcategory)
      .map((p) => p.subcategory),
  )
  const ordered = (SUBCATEGORY_ORDER[category] ?? []).filter((s) =>
    present.has(s),
  )
  const extras = [...present].filter((s) => !ordered.includes(s))
  return [...ordered, ...extras]
}

