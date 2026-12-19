import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { STALE } from '../../constants/cache'
import { getQueryData, invalidate, setQueryData, useFocusRefetch, useQuery } from '../../lib/query'
import { isSafeStart } from '../../lib/crashRecovery'
import { forgetOfflineTournament, offlineTournament, saveOfflineTournaments } from '../../lib/offlineTournaments'
import { isMyTournament } from '../../utils/offlineTournaments'
import { keepTournament } from './offline/keepMyTournaments'
import { withOlderPage } from '../../utils/commentPages'
import type { MentionUser, MyRegistration, OfflineTournament, TournamentCommentsPage, TournamentCore, TournamentTeamWithRoster } from '../../types'
import {
  fetchComments, fetchCommentsPage, fetchDivisions, fetchMatches, fetchMyRegistration, fetchPools, fetchPublicTournament, fetchTeams,
  fetchTournamentCore, tournamentKeys,
} from './api'

/** @-mention candidates: everyone on a roster, once each. */
export function mentionableFromTeams(teams: readonly TournamentTeamWithRoster[]): MentionUser[] {
  const users: MentionUser[] = []
  const seen = new Set<string>()
  for (const team of teams) {
    for (const m of team.members) {
      const p = m.profiles
      if (p && !seen.has(p.id)) {
        seen.add(p.id)
        users.push({
          id: p.id,
          username: p.username,
          displayName: [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username,
        })
      }
    }
  }
  return users
}

/** A tournament of the viewer's just opened is kept whole this long after, so it never competes with the page. */
export const KEEP_OPENED_MS = 5_000

/**
 * Put the device's copy of one of the viewer's tournaments (#556) in the cache, dated when it was
 * read. Stale, so its readers refetch at once. False when there is no copy.
 */
function seedOfflineTournament(id: string, userId: string): boolean {
  // Shortly after a crash nothing saved on the device is trusted (#316).
  const saved = isSafeStart() ? null : offlineTournament(userId, id)
  if (!saved) return false
  const at = { fetchedAt: saved.savedAt }
  const { tournament, rules, prizes } = saved
  setQueryData(tournamentKeys.saved(id), saved, at)
  setQueryData<TournamentCore>(tournamentKeys.core(id), { tournament, rules, prizes }, at)
  setQueryData(tournamentKeys.teams(id), saved.teams, at)
  setQueryData(tournamentKeys.matches(id), saved.matches, at)
  setQueryData(tournamentKeys.pools(id), saved.pools, at)
  setQueryData(tournamentKeys.divisions(id), saved.divisions, at)
  setQueryData<MyRegistration>(tournamentKeys.mine(id, userId), { ...saved.mine, invites: [], joinRequests: [] }, at)
  return true
}

/**
 * Everything the tournament detail screen reads, as independent cached queries.
 * They all depend only on the route id (and the signed-in user, from the session
 * context — no network hop), so they start together in one request round:
 *   core (tournament + rules + prizes), teams, comments, the viewer's registration
 *   (+ invites + join requests + name), and — once the Schedule or Results tab
 *   has been opened — matches and pools.
 * One of the viewer's own tournaments opens from the device's copy first (#556), all of it at once.
 */
export function useTournamentData(id: string, userId: string | null, opts: { loadMatches: boolean }) {
  // The device's copy of a tournament of theirs, shown until the server answers (#556). It stays in
  // the cache, not in a ref: the page can mount twice (the desktop frame does), and the second mount
  // finds the cache already seeded.
  const triedRef = useRef(false)
  if (!triedRef.current) {
    triedRef.current = true
    if (userId && getQueryData(tournamentKeys.core(id)) === undefined && seedOfflineTournament(id, userId)) {
      invalidate(tournamentKeys.all(id), { refetchActive: false })
    }
  }
  // A link opened cold: the page draws before the saved session is restored.
  useEffect(() => {
    if (!userId || getQueryData(tournamentKeys.core(id)) !== undefined) return
    if (seedOfflineTournament(id, userId)) invalidate(tournamentKeys.all(id))
  }, [id, userId])
  const seeded = getQueryData<OfflineTournament>(tournamentKeys.saved(id)) ?? null
  // A copy's schedule is refreshed with the rest, so Overview never mixes new facts with old scores.
  const loadMatches = opts.loadMatches || !!seeded

  const core = useQuery(tournamentKeys.core(id), () => fetchTournamentCore(id), { staleMs: STALE.detail })
  // The tables answer members only. When they hold nothing for this viewer (a
  // guest, or a player outside the club), the public copy fills the page (#282).
  const hidden = !!core.data && !core.data.tournament
  const pub = useQuery(tournamentKeys.public(id), () => fetchPublicTournament(id), { staleMs: STALE.detail, enabled: hidden })
  const publicView = hidden ? pub.data ?? null : null
  const teams = useQuery(tournamentKeys.teams(id), () => fetchTeams(id), { staleMs: STALE.detail })
  const comments = useQuery(tournamentKeys.comments(id), () => fetchComments(id), { staleMs: STALE.detail })
  const mine = useQuery(
    tournamentKeys.mine(id, userId),
    () => fetchMyRegistration(id, userId as string),
    { staleMs: STALE.detail, enabled: !!userId },
  )
  const matches = useQuery(tournamentKeys.matches(id), () => fetchMatches(id), {
    staleMs: STALE.detail,
    enabled: loadMatches,
  })

  // Pools load with the matches (the Schedule and Results tabs both need them).
  const pools = useQuery(tournamentKeys.pools(id), () => fetchPools(id), {
    staleMs: STALE.detail,
    enabled: loadMatches,
  })

  // Divisions load with the matches too (#623); the public copy has none (one podium there).
  const divisions = useQuery(tournamentKeys.divisions(id), () => fetchDivisions(id), {
    staleMs: STALE.detail,
    enabled: loadMatches && !hidden,
  })

  useFocusRefetch(tournamentKeys.core(id))
  useFocusRefetch(hidden ? tournamentKeys.public(id) : null)
  useFocusRefetch(tournamentKeys.teams(id))
  useFocusRefetch(tournamentKeys.comments(id))
  useFocusRefetch(userId ? tournamentKeys.mine(id, userId) : null)
  useFocusRefetch(loadMatches ? tournamentKeys.matches(id) : null)
  useFocusRefetch(loadMatches ? tournamentKeys.pools(id) : null)

  // Keep the viewer's tournaments on the device for when there's no signal (#556), from answers the
  // server just gave; one they're out of, or that is gone, is dropped.
  const fromServer = (q: { data: unknown; fetchedAt: number }) => q.data !== undefined && q.fetchedAt !== seeded?.savedAt
  const fresh = !!userId && !core.isStale && fromServer(core) && fromServer(mine)
  const whole = [teams, matches, pools, divisions].every(fromServer)
  useEffect(() => {
    if (!fresh || !userId || !core.data || !mine.data) return
    const { tournament } = core.data
    if (!tournament || !isMyTournament(tournament, mine.data.team, userId)) {
      forgetOfflineTournament(userId, id)
      return
    }
    if (whole && teams.data && matches.data && pools.data && divisions.data) {
      saveOfflineTournaments(userId, [{
        ...core.data, tournament, savedAt: Math.min(core.fetchedAt, teams.fetchedAt, matches.fetchedAt),
        teams: teams.data, matches: matches.data, pools: pools.data, divisions: divisions.data,
        announcements: comments.data?.rows.filter(c => c.is_announcement) ?? offlineTournament(userId, id)?.announcements ?? [],
        mine: { team: mine.data.team, profile: mine.data.profile },
      }])
      return
    }
    // The schedule tab hasn't been opened: read the rest in the background.
    const timer = setTimeout(() => { keepTournament(userId, id).catch(() => { /* next time */ }) }, KEEP_OPENED_MS)
    return () => clearTimeout(timer)
  }, [fresh, whole, id, userId, core.data, mine.data, teams.data, matches.data, pools.data, divisions.data, comments.data, core.fetchedAt, teams.fetchedAt, matches.fetchedAt])

  const teamList = publicView ? publicView.teams : teams.data
  const mentionableUsers = useMemo(() => mentionableFromTeams(teamList ?? []), [teamList])

  // "Load earlier": the page before the oldest loaded comment, merged into
  // whatever is cached when it lands (a write's refetch may have replaced it).
  const [loadingEarlierComments, setLoadingEarlier] = useState(false)
  const loadingEarlierRef = useRef(false)
  const loadEarlierComments = useCallback(async () => {
    const page = getQueryData<TournamentCommentsPage>(tournamentKeys.comments(id))
    if (!page?.hasEarlier || !page.cursor || loadingEarlierRef.current) return
    loadingEarlierRef.current = true
    setLoadingEarlier(true)
    try {
      const older = await fetchCommentsPage(id, page.cursor)
      setQueryData<TournamentCommentsPage>(tournamentKeys.comments(id), prev => withOlderPage(prev ?? page, older))
    } catch (e) {
      console.warn('[useTournamentData] load earlier comments', (e as { message?: string })?.message)
    } finally {
      loadingEarlierRef.current = false
      setLoadingEarlier(false)
    }
  }, [id])

  const shown = useMemo(() => {
    if (!hidden) return null
    // Still asking for the public copy: keep the page on its spinner, not on "not found".
    const asking = pub.data === undefined && !pub.error
    const waiting = { isLoading: asking, error: pub.error, refetch: pub.refetch }
    return {
      core: { ...core, ...waiting, data: publicView ? { tournament: publicView.tournament, rules: core.data?.rules ?? null, prizes: core.data?.prizes ?? [] } : (pub.data === undefined ? undefined : core.data) },
      teams: { ...teams, ...waiting, data: publicView?.teams },
      matches: { ...matches, ...waiting, data: publicView?.matches },
      pools: { ...pools, ...waiting, data: publicView?.pools },
    }
  }, [hidden, publicView, pub.data, pub.error, pub.refetch, core, teams, matches, pools])

  return {
    core: shown?.core ?? core, teams: shown?.teams ?? teams, comments, mine,
    matches: shown?.matches ?? matches, pools: shown?.pools ?? pools,
    divisions: hidden ? null : divisions.data ?? null,
    /** Set when the page is the public copy: read-only, with the club to join. */
    publicView,
    /** When what's on screen was read from the server, the oldest part. */
    readAt: Math.min(core.fetchedAt, matches.data ? matches.fetchedAt : Infinity),
    /** The copy's announcements, for when the discussion can't be read. */
    savedAnnouncements: comments.data ? null : seeded?.announcements ?? null,
    mentionableUsers, loadEarlierComments, loadingEarlierComments,
  }
}
