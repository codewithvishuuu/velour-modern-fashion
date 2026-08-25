import type { MetadataRoute } from "next"
import { PRODUCTS } from "@/lib/catalogue"

const BASE = "https://velour.example.com"

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/women`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/men`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/contact`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ]
  const productRoutes: MetadataRoute.Sitemap = PRODUCTS.map((p) => ({
    url: `${BASE}/product/${p.id}`,
    changeFrequency: "weekly",
    priority: 0.8,
  }))
  return [...staticRoutes, ...productRoutes]
}
