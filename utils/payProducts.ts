/**
 * The host form's product picker (#448), pure: one row per product, or per date option when a
 * product has several (a league's dates), and finding a pasted product link among them.
 */
import type { StoreProduct } from '../types'

export type ProductChoice = { productId: string; variantId: string | null; title: string; url: string | null; priceCents: number | null }

export function productChoices(products: StoreProduct[]): ProductChoice[] {
  return products.flatMap((p): ProductChoice[] => {
    const labelled = p.variants.filter(v => v.label)
    if (labelled.length > 1) {
      return labelled.map(v => ({ productId: p.id, variantId: v.id, title: `${p.name} · ${v.label}`, url: p.url, priceCents: v.priceCents ?? p.priceCents }))
    }
    return [{ productId: p.id, variantId: null, title: p.name, url: p.url, priceCents: p.priceCents }]
  })
}

/** The path of a product link, without query or trailing slash: how links are compared. */
export function productPath(link: string): string | null {
  try {
    const u = new URL(link.trim())
    return u.pathname.replace(/\/+$/, '').toLowerCase() || null
  } catch {
    return null
  }
}

/** The product a pasted link points at (the first option when it has several), or null. */
export function productFromLink(choices: ProductChoice[], link: string): ProductChoice | null {
  const path = productPath(link)
  if (!path) return null
  return choices.find(c => c.url && productPath(c.url) === path) ?? null
}

/**
 * Which store the product picker reads (Dec 3 2026): the one the host tapped, else the game's
 * linked store, else the first, but only ever a store still in the list. The picker used to keep
 * the store it first saw, so after a store was removed it kept asking Squarespace for that one's
 * products, which answered "no such store" (404) and the picker said it couldn't find products.
 */
export function activeStoreId(picked: string | null, linked: string | null | undefined, stores: { id: string }[]): string | null {
  const has = (id: string | null | undefined): id is string => !!id && stores.some(s => s.id === id)
  if (has(picked)) return picked
  if (has(linked)) return linked
  return stores[0]?.id ?? null
}
