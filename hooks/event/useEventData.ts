import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getQueryData, invalidate, setQueryData, useFocusRefetch, useQuery } from '../../lib/query'
import { takeEventSeed } from '../../lib/eventSeed'
import { isSafeStart } from '../../lib/crashRecovery'
import { forgetOfflineGame, offlineGame, saveOfflineGames } from '../../lib/offlineGames'
import { isMyGame } from '../../utils/offlineGames'
import { useSession } from '../../contexts/session'
import { STALE } from '../../constants'
import { toAnonymousGuest } from '../../utils/guests'
import type {
  EventCohostWithProfile,
  EventCommentWithAuthor,
  EventCommentsPage,
  EventGuest,
  EventWithDetails,
} from '../../types'
import { eventKeys } from './keys'
import { withOlderPage } from '../../utils/commentPages'
import { deriveRoster } from './derive'
import { fetchEventCohosts, fetchEventComments, fetchEventCommentsPage, fetchEventDetail, fetchEventGuests, fetchViewerProfile } from './api'

const EMPTY_GUESTS: EventGuest[] = []
const EMPTY_COHOSTS: EventCohostWithProfile[] = []
const EMPTY_COMMENTS: EventCommentWithAuthor[] = []

/**
 * Put the device's copy of one of the viewer's games (#556) in the cache, dated when it was read.
 * Stale, so its readers refetch at once. Returns that date, or null when there is no copy.
 */
function seedOfflineGame(id: string, userId: string): number | null {
  // Shortly after a crash nothing saved on the device is trusted (#316).
  const saved = isSafeStart() ? null : offlineGame(userId, id)
  if (!saved) return null
  const at = { fetchedAt: saved.savedAt }
  setQueryData(eventKeys.root(id), saved.event, at)
  setQueryData(eventKeys.guests(id), saved.guests, at)
  setQueryData(eventKeys.cohosts(id), saved.cohosts, at)
  return saved.savedAt
}

/**
 * Everything the event detail screen reads, fetched in ONE parallel round:
 * the event row (host, attendees with profiles, tags), +1 guests, co-hosts,
 * comments — each only needs the id — plus the viewer's own profile.
 *
 * Each piece is its own `lib/query` key under `event:<id>`, so a write can
 * patch just that piece with `setQueryData`, and `invalidate('event:<id>')`
 * (the `/host` edit) refreshes all of them. Refocusing refetches only what is
 * older than `STALE.detail`.
 */
export function useEventData(id: string) {
  const { userId } = useSession()
  const opts = { staleMs: STALE.detail }

  // A shared /event/<id> link's page carries the event (#244): show it at once, as stale data
  // every reader refetches straight away. Join and host actions wait for that fetch (seedOnly).
  // Without one, the viewer's own games open from the device's copy (#556), the same way.
  // The ref holds the copy's date: `seedOnly` until the server's answer replaces it.
  const seededRef = useRef<number | null | undefined>(undefined)
  if (seededRef.current === undefined) {
    seededRef.current = null
    if (getQueryData(eventKeys.root(id)) === undefined) {
      const seed = takeEventSeed(id)
      if (seed) {
        const at = { fetchedAt: Math.min(seed.at, Date.now()) }
        setQueryData(eventKeys.root(id), seed.event as EventWithDetails, at)
        setQueryData(eventKeys.cohosts(id), seed.cohosts as EventCohostWithProfile[])
        setQueryData(eventKeys.guests(id), (seed.guests as Parameters<typeof toAnonymousGuest>[0][]).map(toAnonymousGuest))
        invalidate(eventKeys.root(id), { refetchActive: false })
        seededRef.current = at.fetchedAt
      } else if (userId) {
        seededRef.current = seedOfflineGame(id, userId)
        if (seededRef.current !== null) invalidate(eventKeys.root(id), { refetchActive: false })
      }
    }
  }
  // A link opened cold: the page draws before the saved session is restored.
  useEffect(() => {
    if (!userId || getQueryData(eventKeys.root(id)) !== undefined) return
    const at = seedOfflineGame(id, userId)
    if (at === null) return
    seededRef.current = at
    invalidate(eventKeys.root(id))
  }, [id, userId])

  const main = useQuery(eventKeys.root(id), () => fetchEventDetail(id), opts)
  const guests = useQuery(eventKeys.guests(id), () => fetchEventGuests(id, !!userId), opts)
  const cohosts = useQuery(eventKeys.cohosts(id), () => fetchEventCohosts(id), opts)
  const comments = useQuery(eventKeys.comments(id), () => fetchEventComments(id), opts)
  const viewer = useQuery(
    userId ? eventKeys.viewerProfile(userId) : null,
    () => fetchViewerProfile(userId as string),
    { staleMs: STALE.profile },
  )

  useFocusRefetch(eventKeys.root(id))
  useFocusRefetch(eventKeys.guests(id))
  useFocusRefetch(eventKeys.cohosts(id))
  useFocusRefetch(eventKeys.comments(id))

  const event = main.data ?? undefined
  // Keep the viewer's games on the device for when there's no signal (#556), from answers the
  // server just gave; a game they left, or that is gone, is dropped.
  const fresh = !!userId && main.data !== undefined && !main.isStale && main.fetchedAt !== seededRef.current
  useEffect(() => {
    if (!fresh || !userId) return
    if (main.data && guests.data && cohosts.data) {
      if (isMyGame(main.data, cohosts.data, userId)) {
        saveOfflineGames(userId, [{ savedAt: main.fetchedAt, event: main.data, guests: guests.data, cohosts: cohosts.data }])
      } else forgetOfflineGame(userId, id)
    } else if (main.data === null) forgetOfflineGame(userId, id)
  }, [fresh, id, userId, main.data, main.fetchedAt, guests.data, cohosts.data])

  const roster = useMemo(() => deriveRoster(event, guests.data), [event, guests.data])

  // "Load earlier": the page before the oldest loaded comment, merged into
  // whatever is cached when it lands (a refetch may have replaced it meanwhile).
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const loadingEarlierRef = useRef(false)
  const loadEarlierComments = useCallback(async () => {
    const page = getQueryData<EventCommentsPage>(eventKeys.comments(id))
    if (!page?.hasEarlier || !page.cursor || loadingEarlierRef.current) return
    loadingEarlierRef.current = true
    setLoadingEarlier(true)
    try {
      const older = await fetchEventCommentsPage(id, page.cursor)
      setQueryData<EventCommentsPage>(eventKeys.comments(id), prev => withOlderPage(prev ?? page, older))
    } catch (e) {
      console.warn('[useEventData] load earlier comments', (e as { message?: string })?.message)
    } finally {
      loadingEarlierRef.current = false
      setLoadingEarlier(false)
    }
  }, [id])

  const [refreshing, setRefreshing] = useState(false)
  const refetchAll = useCallback(async () => {
    await Promise.all([
      main.refetch({ force: true }),
      guests.refetch({ force: true }),
      cohosts.refetch({ force: true }),
      comments.refetch({ force: true }),
    ])
  }, [main.refetch, guests.refetch, cohosts.refetch, comments.refetch])

  /** Pull-to-refresh: one parallel round; what is on screen stays until it lands. */
  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await refetchAll()
    } finally {
      setRefreshing(false)
    }
  }, [refetchAll])

  // The shell waits for the row, guests and co-hosts (the roster and host
  // actions need all three). Comments load behind their own spinner.
  const isLoading = main.isLoading || guests.isLoading || cohosts.isLoading
  const loadError = (!main.data && main.error) || (!guests.data && guests.error) || null

  return {
    id,
    userId,
    event,
    /** `true` once the row request finished and the event does not exist (or is hidden by RLS). */
    notFound: main.data === null,
    allGuests: guests.data ?? EMPTY_GUESTS,
    cohosts: cohosts.data ?? EMPTY_COHOSTS,
    comments: comments.data?.rows ?? EMPTY_COMMENTS,
    commentsLoading: comments.isLoading,
    /** Older comments exist beyond the loaded window (latest EVENT_COMMENTS_PAGE first). */
    hasEarlierComments: comments.data?.hasEarlier ?? false,
    loadingEarlierComments: loadingEarlier,
    loadEarlierComments,
    viewerProfile: viewer.data ?? null,
    roster,
    isLoading,
    /** Showing the copy the page arrived with (#244), or the device's (#556), until the first fetch lands: don't offer Join or host actions on it. */
    seedOnly: seededRef.current !== null && main.fetchedAt === seededRef.current,
    /** When what's on screen was read from the server. */
    readAt: main.fetchedAt,
    /** No comments because they couldn't be read, not because there are none. */
    commentsFailed: !comments.data && !!comments.error,
    loadError,
    refresh,
    refreshing,
    retry: refetchAll,
  }
}

