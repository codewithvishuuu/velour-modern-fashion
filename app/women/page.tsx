import type { Metadata } from "next"
import ListingPage from "@/components/ListingPage"

export const metadata: Metadata = {
  title: "Women",
  alternates: {
    canonical: "/women",
  },
  description:
    "Explore the VELOUR women's collection — considered silhouettes, refined essentials, tailoring and knitwear designed for now.",
  openGraph: {
    title: "Women | VELOUR",
    description: "Considered silhouettes and refined essentials.",
  },
}

export default async function WomenPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  return <ListingPage category="women" searchParams={params} />
}

