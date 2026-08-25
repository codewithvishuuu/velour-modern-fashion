"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ChevronDownIcon } from "./Icons"

const SORT_OPTIONS = [
  { value: "featured", label: "Featured" },
  { value: "price-low", label: "Price low → high" },
  { value: "price-high", label: "Price high → low" },
  { value: "newest", label: "Newest" },
]

export default function SortSelect({ value }: { value: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  function onChange(sort: string) {
    const params = new URLSearchParams(searchParams.toString())
    if (sort === "featured") {
      params.delete("sort")
    } else {
      params.set("sort", sort)
    }
    const qs = params.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  return (
    <label className="sort-control">
      Sort
      <span style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
        <select
          className="sort-select"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Sort products"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </span>
    </label>
  )
}

export function SortChevron() {
  return <ChevronDownIcon size={12} />
}
