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
