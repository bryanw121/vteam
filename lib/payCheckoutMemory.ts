/**
 * Which holds the player has opened the checkout for (Dec 3 2026), so the pay panel says
 * "Payment pending" instead of offering Pay again. In memory, and on web in the tab's
 * sessionStorage so a reload keeps it. A miss only shows the Pay button, never blocks paying.
 */
const KEY = 'vteam.payCheckoutOpened'
const opened = new Set<string>()

function load(): void {
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(KEY) : null
    if (raw) for (const id of JSON.parse(raw) as string[]) opened.add(id)
  } catch { /* storage blocked: memory only */ }
}
load()

export function markCheckoutOpened(holdId: string): void {
  opened.add(holdId)
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(KEY, JSON.stringify([...opened].slice(-20)))
  } catch { /* storage blocked: memory only */ }
}

export function wasCheckoutOpened(holdId: string | null | undefined): boolean {
  return !!holdId && opened.has(holdId)
}
