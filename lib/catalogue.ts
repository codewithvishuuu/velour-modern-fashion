import type { Product } from "./data"
import { GENERATED_PRODUCTS } from "./generated-products"

/**
 * Active catalogue = base demo catalogue + imported listings.
 *
 * To switch to generated-only mode (imported products exclusively),
 * change this line to:
 *   export const PRODUCTS: Product[] = [...GENERATED_PRODUCTS]
 */
export const PRODUCTS: Product[] = [...GENERATED_PRODUCTS]
