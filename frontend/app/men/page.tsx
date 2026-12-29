import type { Metadata } from "next"
import ListingPage from "@/components/ListingPage"

export const metadata: Metadata = {
  title: "Men",
  alternates: {
    canonical: "/men",
  },
  description:
    "Explore the VELOUR men's collection — precise outerwear, honest fabrics and shirting built on fit, not trend.",
  openGraph: {
    title: "Men | VELOUR",
    description: "Elevated everyday menswear built on fit, not trend.",
  },
}

export default async function MenPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  return <ListingPage category="men" searchParams={params} />
}

