/**
 * The tournament creation wizard's state (#325): the draft, the step, and the
 * clubs the creator can link it to (optional, #401). Pure rules live in utils/tournamentDraft.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { queryKey, useQuery } from '../../lib/query'
import { STALE } from '../../constants/cache'
import { TOURNAMENT_TOTAL_STEPS, newTournamentDraft, sortTournamentClubs, tournamentProblems } from '../../utils/tournamentDraft'
import type { TournamentClubOption, TournamentDraft, TournamentFormErrors, TournamentFormProblem } from '../../types'

export const tournamentClubsKey = (userId: string | null) => queryKey('clubs', 'member', userId)

/** Clubs the player belongs to, the ones they run first: a tournament can be linked to any of them (#401). */
export async function fetchTournamentClubs(userId: string): Promise<TournamentClubOption[]> {
  const { data, error } = await supabase
    .from('club_members')
    .select('role, clubs (id, name)')
    .eq('user_id', userId)
  if (error) throw error
  const clubs = ((data ?? []) as { role: string | null; clubs: Pick<TournamentClubOption, 'id' | 'name'> | null }[])
    .filter(m => !!m.clubs)
    .map(m => ({ ...(m.clubs as Pick<TournamentClubOption, 'id' | 'name'>), role: m.role }))
  return sortTournamentClubs(clubs)
}

/** The clubs a tournament is linked to (#401); before that migration, its one club. */
export async function fetchTournamentClubIds(id: string, fallback: string | null): Promise<string[]> {
  const { data, error } = await supabase.from('tournament_clubs').select('club_id').eq('tournament_id', id).order('created_at')
  if (error) return fallback ? [fallback] : []
  const ids = ((data ?? []) as { club_id: string }[]).map(r => r.club_id)
  // club_id is always the first linked club, so a tournament with one has at least that.
  return ids.length || !fallback ? ids : [fallback]
}

/** `seed`: a saved tournament's draft when editing; it replaces the blank draft once. */
export function useTournamentDraft(userId: string | null, seed: TournamentDraft | null = null) {
  const [draft, setDraft] = useState<TournamentDraft>(newTournamentDraft)
  const [step, setStep] = useState(0)
  /** Steps whose Next (or the save) found something: their errors stay up to date from then on. */
  const [tried, setTried] = useState<readonly number[]>([])
  /** The blank draft, or the saved tournament's: `changed` compares with it. */
  const blank = useRef(draft)

  const clubsQuery = useQuery<TournamentClubOption[]>(
    userId ? tournamentClubsKey(userId) : null,
    () => fetchTournamentClubs(userId as string),
    { staleMs: STALE.feed, enabled: !!userId },
  )
  const clubs = clubsQuery.data ?? []

  const update = useCallback((patch: Partial<TournamentDraft>) => {
    setDraft(prev => ({ ...prev, ...patch }))
  }, [])

  // Editing (#402): seed the draft once from the saved tournament.
  const seeded = useRef(false)
  useEffect(() => {
    if (!seed || seeded.current) return
    seeded.current = true
    setDraft(seed)
  }, [seed])

  // Checked when asked, not only on the last draw: a start can pass while the preview is open.
  const findProblems = () => tournamentProblems(draft, { nowMs: Date.now(), saved: seed })
  const errors: TournamentFormErrors = tried.length > 0
    ? Object.fromEntries(findProblems().filter(p => tried.includes(p.step)).map(p => [p.field, p.message]))
    : {}

  /** Goes to the step of a problem and shows it at its field; the wizard scrolls to it. */
  function showProblem(problem: TournamentFormProblem | undefined): TournamentFormProblem | null {
    if (!problem) return null
    setTried(prev => (prev.includes(problem.step) ? prev : [...prev, problem.step]))
    setStep(problem.step)
    return problem
  }

  /** Next step, or what stops it on this one. */
  function goNext(): TournamentFormProblem | null {
    const stop = showProblem(findProblems().find(p => p.step === step))
    if (!stop) setStep(s => Math.min(s + 1, TOURNAMENT_TOTAL_STEPS - 1))
    return stop
  }

  /** What stops a save, on any step. */
  const checkAll = () => showProblem(findProblems()[0])

  /** Previous step; false on the first step (the screen leaves). */
  const goBack = useCallback((): boolean => {
    if (step === 0) return false
    setStep(s => s - 1)
    return true
  }, [step])

  return {
    draft,
    update,
    step,
    errors,
    changed: JSON.stringify(draft) !== JSON.stringify(seed ?? blank.current),
    goNext,
    checkAll,
    goBack,
    /** Both steps on screen: the one being filled in, so a narrowed window opens on it. */
    setStep,
    clubs,
    clubsLoading: clubsQuery.isLoading,
    clubsError: !!clubsQuery.error && !clubsQuery.data,
    retryClubs: () => { void clubsQuery.refetch({ force: true }) },
  }
}
