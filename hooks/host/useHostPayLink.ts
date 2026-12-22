import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchPaymentLink, fetchTeamPass } from '../event/setup/api'
import { setEventPaymentLink, setEventTeamPass } from './useStoreProducts'
import { formatPriceAmount } from '../../utils'
import { DEFAULT_TEAM_SPOTS, clampTeamSpots } from '../../utils/teamPassSpots'
import type { HostPayLink, HostPayMode, HostTeamPass } from '../../types'

/**
 * How players pay for the game in the host form (#448): Free, Squarespace (a product from the
 * host's store) or Venmo. An edit starts from the game's saved product. `save(ids)` links each
 * saved game to the product (a Repeat links every date to it), or unlinks an edited game that
 * no longer uses Squarespace; the game is saved either way.
 */
export function useHostPayLink(editId: string | null, setPriceText: (text: string) => void, priceText: string, againId: string | null = null) {
  const [mode, setModeState] = useState<HostPayMode>(() => (priceText ? 'venmo' : 'free'))
  const [link, setLink] = useState<HostPayLink | null>(null)
  const savedLink = useRef(false)
  // The optional Team pass (Dec 5 2026), linked beside the product.
  const [team, setTeam] = useState<HostTeamPass | null>(null)
  const savedTeam = useRef(false)
  /** The host changed how players pay (what loading an edit does isn't a change). */
  const [changed, setChanged] = useState(false)

  useEffect(() => {
    if (!editId) return
    let live = true
    void fetchPaymentLink(editId).then(row => {
      if (!live || !row) return
      savedLink.current = true
      setLink({ storeId: row.store_id, productId: row.product_id, variantId: row.variant_id, productUrl: row.product_url, productTitle: row.product_title ?? 'Product', priceCents: row.price_cents })
      setModeState('squarespace')
    }).catch(() => {})
    void fetchTeamPass(editId).then(row => {
      if (!live || !row) return
      savedTeam.current = true
      setTeam({ storeId: row.store_id, productId: row.product_id, variantId: row.variant_id, productUrl: row.product_url, productTitle: row.product_title ?? 'Team pass', priceCents: row.price_cents, spots: row.spots })
    }).catch(() => {})
    return () => { live = false }
  }, [editId])

  // Post again: a game paid through Squarespace needs its product picked again (a product can be for one date).
  useEffect(() => {
    if (editId || !againId) return
    let live = true
    void fetchPaymentLink(againId).then(row => { if (live && row) setModeState('squarespace') }).catch(() => {})
    return () => { live = false }
  }, [editId, againId])

  // The edit form fills priceText after mount: a priced game that isn't on Squarespace is Venmo.
  useEffect(() => {
    if (mode === 'free' && priceText && !link) setModeState('venmo')
  }, [priceText]) // eslint-disable-line react-hooks/exhaustive-deps

  const setMode = useCallback((next: HostPayMode) => {
    setChanged(true)
    setModeState(next)
    if (next === 'free') setPriceText('')
    if (next === 'squarespace' && link) setPriceText(formatPriceAmount(link.priceCents / 100))
  }, [link, setPriceText])

  const pick = useCallback((next: HostPayLink) => {
    setChanged(true)
    setLink(next)
    setModeState('squarespace')
    setPriceText(formatPriceAmount(next.priceCents / 100))
    // A Team pass is from the same store and a different product.
    setTeam(t => (t && (t.storeId !== next.storeId || (t.productId === next.productId && t.variantId === next.variantId)) ? null : t))
  }, [setPriceText])

  const pickTeam = useCallback((next: HostPayLink) => {
    setChanged(true)
    setTeam(t => ({ ...next, spots: t?.spots ?? DEFAULT_TEAM_SPOTS }))
  }, [])
  const setTeamSpots = useCallback((spots: number) => {
    setChanged(true)
    setTeam(t => (t ? { ...t, spots: clampTeamSpots(spots) } : t))
  }, [])
  const clearTeam = useCallback(() => { setChanged(true); setTeam(null) }, [])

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

  /** After `save`: the Team pass, linked or unlinked the same way. False when it didn't save. */
  const saveTeam = useCallback(async (ids: string[]): Promise<boolean> => {
    const target = mode === 'squarespace' && link ? team : null
    if (!target && !savedTeam.current) return true
    try {
      for (const id of ids) await setEventTeamPass(id, target)
      return true
    } catch {
      return false
    }
  }, [mode, link, team])

  const reset = useCallback(() => { setLink(null); setTeam(null); setModeState('free'); setChanged(false); savedLink.current = false; savedTeam.current = false }, [])

  return { mode, setMode, link, pick, team, pickTeam, setTeamSpots, clearTeam, save, saveTeam, reset, changed }
}
