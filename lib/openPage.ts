import type { Href } from 'expo-router'

/**
 * Open a page from a card or a row, once (Dec 21 2026: a double-click on a game card opened the
 * game twice, so Back showed the same game again). A push is ignored when that page is already on
 * show, or is the one being opened. The layout says which page is on show (`notePath`), so going
 * back and opening the same card again works however fast. A link to another part of the page on
 * show (`?tab=people`) still opens.
 */
let shown = ''
let opening: { address: string; from: string; at: number } | null = null
/** A push that never got anywhere (the router wasn't ready) doesn't block the next tap for long. */
const OPENING_MS = 2000

export function notePath(pathname: string): void {
  if (opening && pathname !== opening.from) opening = null
  shown = pathname
}

/** The path, and the query without `from` (where Back goes, not what the page shows). */
function split(address: string): { path: string; view: string } {
  const [path, query = ''] = address.split('#')[0].split('?')
  return { path, view: query.split('&').filter(q => q && !q.startsWith('from=')).join('&') }
}

export function openPage(router: { push: (href: Href) => void }, href: Href): void {
  const address = String(href)
  const { path, view } = split(address)
  if (path === shown && !view) return
  if (opening && opening.address === address && opening.from === shown && Date.now() - opening.at < OPENING_MS) return
  opening = { address, from: shown, at: Date.now() }
  router.push(href)
}

/** Test-only. */
export function __resetOpenPage(): void {
  shown = ''
  opening = null
}
