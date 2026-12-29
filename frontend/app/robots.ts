import type { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/search", "/cart", "/checkout", "/login"],
    },
    sitemap: "https://velour.example.com/sitemap.xml",
  }
}
