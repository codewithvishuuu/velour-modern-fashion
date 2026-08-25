export interface Product {
  id: string
  name: string
  category: "women" | "men"
  subcategory: string
  price: number
  compareAtPrice?: number
  description: string
  sizes: string[]
  images: [string, string]
  featured: boolean
  isNew: boolean
  trending: boolean
}

const U = (id: string, w = 900) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`

export const BASE_PRODUCTS: Product[] = [
  // ---------------- WOMEN ----------------
  {
    id: "aurelia-wool-coat",
    name: "Aurelia Wool Coat",
    category: "women",
    subcategory: "Outerwear",
    price: 289,
    compareAtPrice: 359,
    description:
      "A double-faced wool coat cut with a relaxed shoulder and clean hidden closure. Fully lined, with deep welt pockets and a belt that cinches or ties away.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1539533018447-63fcce2678e3"), U("1445205170230-053b83016050")],
    featured: true,
    isNew: false,
    trending: true,
  },
  {
    id: "luna-satin-slip-dress",
    name: "Luna Satin Slip Dress",
    category: "women",
    subcategory: "Dresses",
    price: 165,
    description:
      "Bias-cut satin that skims rather than clings, finished with delicate adjustable straps. Falls to a fluid midi length that moves beautifully.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1496747611176-843222e1e57c"), U("1487222477894-8943e31ef7b2")],
    featured: true,
    isNew: true,
    trending: false,
  },
  {
    id: "noir-tailored-blazer",
    name: "Noir Tailored Blazer",
    category: "women",
    subcategory: "Jackets",
    price: 215,
    description:
      "Sharp single-breasted tailoring in a structured stretch weave. Peak lapels, horn-effect buttons and a length designed to layer over everything.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1525507119028-ed4c629a60a3"), U("1539533018447-63fcce2678e3")],
    featured: true,
    isNew: false,
    trending: true,
  },
  {
    id: "solene-ribbed-knit-top",
    name: "Solène Ribbed Knit Top",
    category: "women",
    subcategory: "Tops",
    price: 85,
    description:
      "A second-skin ribbed knit with a scoop neckline and subtle sheen. The kind of layering piece that quietly pulls every outfit together.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1594633312681-425c7b97ccd1"), U("1509631179647-0177331693ae")],
    featured: false,
    isNew: true,
    trending: false,
  },
  {
    id: "margaux-pleated-midi-skirt",
    name: "Margaux Pleated Midi Skirt",
    category: "women",
    subcategory: "Skirts",
    price: 135,
    description:
      "Sunray pleats in a weighted recycled fabric that hold their shape all day. Sits high on the waist and finishes mid-calf.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1515886657613-9f3515b0c78f"), U("1490481651871-ab68de25d43d")],
    featured: true,
    isNew: false,
    trending: false,
  },
  {
    id: "elise-high-rise-straight-denim",
    name: "Elise High-Rise Straight Denim",
    category: "women",
    subcategory: "Denim",
    price: 120,
    compareAtPrice: 150,
    description:
      "Rigid-feel denim with just enough give, cut high on the waist with a true straight leg. A vintage-clean wash without distressing.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1542272604-787c3835535d"), U("1555529669-e69e7aa0ba9a")],
    featured: false,
    isNew: false,
    trending: true,
  },
  {
    id: "camille-cashmere-crewneck",
    name: "Camille Cashmere Crewneck",
    category: "women",
    subcategory: "Knitwear",
    price: 195,
    description:
      "Grade-A Mongolian cashmere knitted to a mid-weight gauge. Relaxed through the body with ribbed cuffs and a softly rounded neckline.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1509631179647-0177331693ae"), U("1594633312681-425c7b97ccd1")],
    featured: true,
    isNew: true,
    trending: false,
  },
  {
    id: "vesper-silk-blouse",
    name: "Vesper Silk Blouse",
    category: "women",
    subcategory: "Tops",
    price: 145,
    description:
      "Sandwashed silk with a soft lustre, shaped with a blouson body and covered placket. Tucks cleanly or wears loose.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1596755094514-f87e34085b2c"), U("1485968579580-b6d095142e6e")],
    featured: false,
    isNew: false,
    trending: true,
  },
  {
    id: "odette-wide-leg-trousers",
    name: "Odette Wide-Leg Trousers",
    category: "women",
    subcategory: "Trousers",
    price: 155,
    description:
      "Fluid tailoring in a crease-resistant twill, sitting high on the waist and falling into an elongating wide leg. Pressed front crease included.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1529139574466-a303027c1d8b"), U("1515886657613-9f3515b0c78f")],
    featured: false,
    isNew: true,
    trending: false,
  },
  {
    id: "fleur-quilted-shoulder-bag",
    name: "Fleur Quilted Shoulder Bag",
    category: "women",
    subcategory: "Accessories",
    price: 175,
    description:
      "Diamond-quilted leather with an antiqued gold chain that converts from shoulder to crossbody. Suede-lined interior with a slip pocket.",
    sizes: ["One Size"],
    images: [U("1584917865442-de89df76afd3"), U("1548036328-c9fa89d128fa")],
    featured: true,
    isNew: false,
    trending: false,
  },
  {
    id: "isabeau-linen-wrap-dress",
    name: "Isabeau Linen Wrap Dress",
    category: "women",
    subcategory: "Dresses",
    price: 185,
    description:
      "Washed European linen wrapped into a silhouette that flatters without effort. Self-tie waist, three-quarter sleeves, breathable year-round.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1490481651871-ab68de25d43d"), U("1469334031218-e382a71b716b")],
    featured: false,
    isNew: false,
    trending: true,
  },

  // ---------------- MEN ----------------
  {
    id: "atelier-knit-polo",
    name: "Atelier Knit Polo",
    category: "men",
    subcategory: "Tops",
    price: 110,
    description:
      "Fine-gauge merino knit reworks the polo with a knitted collar and two-button placket. Smart enough for dinner, easy enough for weekends.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1521572163474-6864f9cf17ab"), U("1576566588028-4147f3842f27")],
    featured: true,
    isNew: true,
    trending: false,
  },
  {
    id: "meridian-wool-overcoat",
    name: "Meridian Wool Overcoat",
    category: "men",
    subcategory: "Outerwear",
    price: 320,
    compareAtPrice: 395,
    description:
      "An Italian wool-blend overcoat with a clean notch lapel and concealed placket. Cut long and lean to wear over tailoring or denim alike.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1554412933-514a83d2f3c8"), U("1520975954732-35dd22299614")],
    featured: true,
    isNew: false,
    trending: true,
  },
  {
    id: "kobe-leather-bomber",
    name: "Kobe Leather Bomber",
    category: "men",
    subcategory: "Jackets",
    price: 395,
    description:
      "Full-grain lamb leather broken in from day one. Ribbed collar and cuffs, tonal hardware, and a lining that layers smoothly over knitwear.",
    sizes: ["S", "M", "L", "XL"],
    images: [U("1551028719-00167b16eac5"), U("1591047139829-d91aecb6caea")],
    featured: false,
    isNew: false,
    trending: true,
  },
  {
    id: "ashford-oxford-shirt",
    name: "Ashford Oxford Shirt",
    category: "men",
    subcategory: "Shirts",
    price: 95,
    description:
      "A perfectly imperfect oxford in yarn-dyed cotton, garment-washed for immediate softness. Single patch pocket and a button-down collar that behaves.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1552374196-c4e7ffc6e126"), U("1576566588028-4147f3842f27")],
    featured: true,
    isNew: false,
    trending: false,
  },
  {
    id: "rowen-cotton-twill-trousers",
    name: "Rowen Cotton Twill Trousers",
    category: "men",
    subcategory: "Trousers",
    price: 125,
    description:
      "Chino-adjacent but sharper, in a dry Japanese twill with a touch of stretch. Tapered leg, extended waistband tab, hidden coin pocket.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1611312449408-fcece27cdbb7"), U("1554412933-514a83d2f3c8")],
    featured: false,
    isNew: true,
    trending: false,
  },
  {
    id: "marlow-cashmere-sweater",
    name: "Marlow Cashmere Sweater",
    category: "men",
    subcategory: "Knitwear",
    price: 210,
    description:
      "Two-ply cashmere with a substantial hand and a clean crew neckline. Fully fashioned seams mean it keeps its shape season after season.",
    sizes: ["S", "M", "L", "XL"],
    images: [U("1434389677669-e08b4cac3105"), U("1520975954732-35dd22299614")],
    featured: true,
    isNew: false,
    trending: true,
  },
  {
    id: "dex-relaxed-straight-denim",
    name: "Dex Relaxed Straight Denim",
    category: "men",
    subcategory: "Denim",
    price: 130,
    description:
      "13oz selvedge-inspired denim in an easy relaxed straight fit. Mid-indigo rinse that fades honestly with wear.",
    sizes: ["S", "M", "L", "XL"],
    images: [U("1591369822096-ffd140ec948f"), U("1542272604-787c3835535d")],
    featured: false,
    isNew: true,
    trending: false,
  },
  {
    id: "soren-linen-shirt",
    name: "Søren Linen Shirt",
    category: "men",
    subcategory: "Shirts",
    price: 105,
    description:
      "Garment-washed linen with a camp collar and a boxy, breathable cut. Designed to wrinkle gracefully from breakfast to beach.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1576566588028-4147f3842f27"), U("1521572163474-6864f9cf17ab")],
    featured: false,
    isNew: false,
    trending: false,
  },
  {
    id: "vantage-tailored-blazer",
    name: "Vantage Tailored Blazer",
    category: "men",
    subcategory: "Jackets",
    price: 245,
    description:
      "Half-canvassed tailoring in a four-season wool blend. Soft natural shoulder, two-button front, working cuff buttons as standard.",
    sizes: ["S", "M", "L", "XL"],
    images: [U("1519085360753-af0119f7cbe7"), U("1611312449408-fcece27cdbb7")],
    featured: false,
    isNew: false,
    trending: false,
  },
  {
    id: "atlas-merino-crewneck",
    name: "Atlas Merino Crewneck",
    category: "men",
    subcategory: "Tops",
    price: 98,
    description:
      "Extra-fine merino spun to a lightweight gauge that regulates temperature naturally. Trim fit that disappears under jackets.",
    sizes: ["XS", "S", "M", "L", "XL"],
    images: [U("1576566588028-4147f3842f27"), U("1521572163474-6864f9cf17ab")],
    featured: false,
    isNew: false,
    trending: false,
  },
  {
    id: "ellis-slim-leather-watch",
    name: "Ellis Slim Leather Watch",
    category: "men",
    subcategory: "Accessories",
    price: 185,
    description:
      "A 38mm brushed case on a vegetable-tanned strap, powered by a silent quartz movement. Sapphire-coated glass, 5ATM water resistance.",
    sizes: ["One Size"],
    images: [U("1524592094714-0f0654e20314"), U("1524805444758-089896715c14")],
    featured: false,
    isNew: false,
    trending: false,
  },
]

/**
 * Curated subcategory display order per category.
 * Filters only ever show subcategories that exist in the ACTIVE catalogue.
 */
export const SUBCATEGORY_ORDER: Record<"women" | "men", string[]> = {
  women: [
    "Dresses",
    "Tops",
    "Knitwear",
    "Jackets",
    "Outerwear",
    "Denim",
    "Trousers",
    "Skirts",
    "Accessories",
  ],
  men: [
    "Shirts",
    "Tops",
    "Knitwear",
    "Jackets",
    "Outerwear",
    "Denim",
    "Trousers",
    "Accessories",
  ],
}

export const CATEGORY_META: Record<
  "women" | "men",
  { title: string; description: string }
> = {
  women: {
    title: "Women",
    description:
      "Considered silhouettes and refined essentials — tailoring, knitwear and dresses designed to move between occasions without effort.",
  },
  men: {
    title: "Men",
    description:
      "Elevated everyday menswear — precise outerwear, honest fabrics and shirting built on fit, not trend.",
  },
}
