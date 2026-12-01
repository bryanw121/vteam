import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchPaymentLink } from '../event/usePayToJoin'
import { setEventPaymentLink } from '../usePaymentStores'
import { formatPriceAmount } from '../../utils'
import type { HostPayLink, HostPayMode } from '../../types'

/**
 * How players pay for the game in the host form (#448): Free, Squarespace (a product from the
 * host's store) or Venmo. An edit starts from the game's saved product. `save(ids)` links each
 * saved game to the product (a Repeat links every date to it), or unlinks an edited game that
 * no longer uses Squarespace; the game is saved either way.
 */
export function useHostPayLink(editId: string | null, setPriceText: (text: string) => void, priceText: string) {
  const [mode, setModeState] = useState<HostPayMode>(() => (priceText ? 'venmo' : 'free'))
  const [link, setLink] = useState<HostPayLink | null>(null)
  const savedLink = useRef(false)

  useEffect(() => {
    if (!editId) return
    let live = true
    void fetchPaymentLink(editId).then(row => {
      if (!live || !row) return
      savedLink.current = true
      setLink({ storeId: row.store_id, productId: row.product_id, variantId: row.variant_id, productUrl: row.product_url, productTitle: row.product_title ?? 'Product', priceCents: row.price_cents })
      setModeState('squarespace')
    }).catch(() => {})
    return () => { live = false }
  }, [editId])

  // The edit form fills priceText after mount: a priced game that isn't on Squarespace is Venmo.
  useEffect(() => {
    if (mode === 'free' && priceText && !link) setModeState('venmo')
  }, [priceText]) // eslint-disable-line react-hooks/exhaustive-deps

  const setMode = useCallback((next: HostPayMode) => {
    setModeState(next)
    if (next === 'free') setPriceText('')
    if (next === 'squarespace' && link) setPriceText(formatPriceAmount(link.priceCents / 100))
  }, [link, setPriceText])

  const pick = useCallback((next: HostPayLink) => {
    setLink(next)
    setModeState('squarespace')
    setPriceText(formatPriceAmount(next.priceCents / 100))
  }, [setPriceText])

  /** After save_event: link (or unlink) each saved game. False when a link didn't save. */
  const save = useCallback(async (ids: string[]): Promise<boolean> => {
    const target = mode === 'squarespace' ? link : null
    if (!target && !savedLink.current) return true
    try {
      for (const id of ids) await setEventPaymentLink(id, target)
      return true
    } catch {
      return false
    }
  }, [mode, link])

  const reset = useCallback(() => { setLink(null); setModeState('free'); savedLink.current = false }, [])

  return { mode, setMode, link, pick, save, reset }
}
