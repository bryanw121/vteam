/**
 * Price parsing and display. No imports, so the Vercel functions in `api/`
 * (link previews, #130) can use it too. Re-exported from `utils/index`.
 */

/** Max digits after the decimal point in a price. USD — cents. */
const PRICE_DECIMALS = 2
/** Guards against a paste like "999999999999" producing nonsense. */
const PRICE_MAX_INTEGER_DIGITS = 6
/** Under a price field whose text isn't one amount. */
export const PRICE_TEXT_ERROR = 'Type one amount, like 5.50.'

/**
 * Clean a price field's raw text **without normalising it**.
 *
 * Deliberately returns a string and preserves in-progress input like `"5."` or
 * `"2.50"`. The price field used to hold a `number` and round-trip every
 * keystroke through `parseFloat` → `String`, which destroyed exactly those:
 * typing `5` `.` `5` `0` gave `5` → `5` (the dot vanished, because
 * `String(parseFloat("5."))` is `"5"`) → `55` → `550`. Trailing zeros were
 * unreachable for the same reason, so no host could enter $5.50.
 *
 * Also collapses multiple decimal points. `"1.2.3"` previously reached
 * `parseFloat`, which silently returns `1.2` — an event priced $1.20 with no
 * indication anything was dropped.
 *
 * A comma or a minus between digits stays as typed ("5,50", "1,250", "10-15"): dropping it turned
 * "5,50" into $550. `parsePrice` reads the commas, and `priceTextProblem` says when it can't.
 */
export function sanitizePriceInput(raw: string): string {
  const stripped = raw.trim().replace(/[^0-9.,-]/g, '')
  if (/[,-]/.test(stripped)) return stripped.slice(0, PRICE_MAX_INTEGER_DIGITS + 6)
  if (stripped === '') return ''

  const firstDot = stripped.indexOf('.')
  let intPart = firstDot === -1 ? stripped : stripped.slice(0, firstDot)
  let decPart = firstDot === -1 ? null : stripped.slice(firstDot + 1).replace(/\./g, '')

  // Trim a runaway integer part, but keep a lone "." usable as ".5".
  if (intPart.length > PRICE_MAX_INTEGER_DIGITS) intPart = intPart.slice(0, PRICE_MAX_INTEGER_DIGITS)
  if (decPart !== null) decPart = decPart.slice(0, PRICE_DECIMALS)

  return decPart === null ? intPart : `${intPart}.${decPart}`
}

/** The amount typed, with its commas read: "5,50" → 5.5, "1,250" → 1250. NaN when it isn't one amount; null when empty. */
function readPrice(text: string): number | null {
  const typed = sanitizePriceInput(text)
  if (typed === '' || typed === '.') return null
  const plain = /^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(typed) ? typed.replace(/,/g, '') : typed.replace(/^(\d*),(\d{0,2})$/, '$1.$2')
  if (plain === '.') return null
  if (!/^(\d+\.?\d*|\.\d+)$/.test(plain) || plain.split('.')[0].length > PRICE_MAX_INTEGER_DIGITS) return Number.NaN
  return Number.parseFloat(plain)
}

/** Why a price field can't be saved as typed ("10-15", "1,2,3"), or null. Empty is fine: free. */
export function priceTextProblem(text: string): string | null {
  return Number.isNaN(readPrice(text) ?? 0) ? PRICE_TEXT_ERROR : null
}

/**
 * Price text → the number to persist. Empty or zero means a free event (null),
 * matching how the rest of the app tests for a paid event (`price > 0`). Text that isn't
 * one amount is null too, so a form checks `priceTextProblem` before it saves.
 */
export function parsePrice(text: string): number | null {
  const n = readPrice(text)
  if (n === null || !Number.isFinite(n) || n <= 0) return null
  // Round to cents so float noise never reaches the DB.
  return Math.round(n * 100) / 100
}

/** Normalise for display on blur: `5.5` → `5.50`, `.5` → `0.50`, `5.` → `5.00`. Text that isn't an amount stays, for its error. */
export function normalizePriceText(text: string): string {
  if (priceTextProblem(text)) return text
  const n = parsePrice(text)
  return n === null ? '' : n.toFixed(PRICE_DECIMALS)
}

/**
 * Price for display. Whole dollars stay clean (`$5`), fractional amounts always
 * show both cents digits (`$5.50`, never `$5.5`).
 */
export function formatPrice(price: number | null | undefined): string {
  if (price == null || price <= 0) return 'Free'
  return `$${price % 1 === 0 ? price : price.toFixed(PRICE_DECIMALS)}`
}

/** Bare amount for a payment deep link — no currency symbol. */
export function formatPriceAmount(price: number): string {
  return price % 1 === 0 ? String(price) : price.toFixed(PRICE_DECIMALS)
}

/** "$12", "$12.50". */
export function formatCents(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`
}
