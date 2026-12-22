import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { useUrlParam } from './useUrlParam'
import { useOutsideSession } from './useOutsideSession'
import { useAlsoOn } from './useAlsoOn'
import { useMoreHere } from './place/useMoreHere'
import { OutsideSessionSheetSlot } from '../components/events/OutsideSessionSheetSlot'
import { VIEW } from '../utils/urlViews'
import { routes } from '../utils/routes'
import { placeSlug } from '../utils/placeSlug'
import { track } from '../lib/analytics'
import { toast } from '../lib/toast'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { OUTSIDE_SESSION_COPY } from '../constants/copy'
import type { EventWithDetails, ExternalSession } from '../types'
import { openPage } from '../lib/openPage'

type Options = {
  /** The loaded feed (outside sessions carry `_external`). */
  events?: readonly EventWithDetails[]
  /** Or the sessions themselves (search results). */
  sessions?: readonly ExternalSession[]
  /** The feed's ⋯ menu for an item (useFeedHiding); absent: no Hide in the sheet. */
  onHide?: (item: EventWithDetails) => void
  /** Keep the session in the address (`/?session=<id>`, the Events tab) or only in memory (search). */
  inUrl?: boolean
  /** For `outside_session_opened`. */
  source?: 'card' | 'search' | 'place'
  /** Link to the place's page (#724); false on that page itself. */
  placeLink?: boolean
}

/**
 * The outside session sheet for a screen (#348): `openSession` for the cards, and the sheet
 * itself to render once. On Events the open session is in the URL, so a shared link opens it;
 * a link to a session that is gone (past, cancelled, never listed) shows the feed and a toast.
 */
const NO_EVENTS: readonly EventWithDetails[] = []

export function useOutsideSessionSheet({ events = NO_EVENTS, sessions: given, onHide, inUrl = true, source = 'card', placeLink = true }: Options) {
  const router = useRouter()
  const [urlId, setUrlId] = useUrlParam('session', VIEW.feed.session, { tab: 'events' })
  const [memoryId, setMemoryId] = useState('')
  const id = inUrl ? urlId : memoryId
  const setId = useCallback((next: string) => {
    if (inUrl) setUrlId(next)
    else setMemoryId(next)
  }, [inUrl, setUrlId])

  const sessions = useMemo(
    () => given ?? events.flatMap(e => (e._external ? [e._external] : [])),
    [given, events],
  )
  const { session, missing } = useOutsideSession(id, sessions)

  // A link's session: counted once, when it shows.
  const counted = useRef<string | null>(null)
  const openedHere = useRef(false)
  useEffect(() => {
    if (!session || counted.current === session.id) return
    counted.current = session.id
    track(ANALYTICS_EVENTS.outsideSessionOpened, {
      surface: session.surface ?? 'none', has_note: !!session.note?.trim(), source: openedHere.current ? source : 'link',
    })
    openedHere.current = false
  }, [session, source])

  useEffect(() => {
    if (!missing) return
    toast.show({ message: OUTSIDE_SESSION_COPY.gone, variant: 'info' })
    setId('')
  }, [missing, setId])

  const openSession = useCallback((s: ExternalSession) => {
    openedHere.current = true
    setId(s.id)
  }, [setId])

  // Hide opens the feed's hide menu, another Modal: only once this sheet has closed (iOS).
  const pendingHide = useRef<EventWithDetails | null>(null)
  const hide = useMemo(() => {
    if (!onHide || !session) return undefined
    const item = events.find(e => e._external?.id === session.id)
    if (!item) return undefined
    return () => { pendingHide.current = item; setId('') }
  }, [onHide, session, events, setId])
  // The place's page opens once the sheet has closed: left open, it would sit over it on native.
  const pendingPlace = useRef<ExternalSession | null>(null)
  const moreHere = useMoreHere(placeLink ? session : null)
  const openPlace = useCallback(() => { pendingPlace.current = session; setId('') }, [session, setId])
  const onClosed = useCallback(() => {
    const at = pendingPlace.current
    pendingPlace.current = null
    if (at) openPage(router, routes.place(at.region, placeSlug(at.venue), source === 'search' ? 'search' : 'session'))
    const item = pendingHide.current
    pendingHide.current = null
    if (item && onHide) onHide(item)
  }, [onHide, router, source])

  const others = useAlsoOn(session, sessions)

  // Mounted from the first session on (web loads it then), and kept, so it can finish closing.
  const opened = useRef(false)
  if (session) opened.current = true
  const sheet = !opened.current ? null : (
    <OutsideSessionSheetSlot
      session={session}
      alsoOn={others}
      onPickOther={s => { openedHere.current = true; setId(s.id) }}
      onDismiss={() => setId('')}
      onHide={hide}
      moreHere={moreHere}
      onOpenPlace={placeLink ? openPlace : undefined}
      onClosed={onClosed}
    />
  )
  return { openSession, sheet }
}
