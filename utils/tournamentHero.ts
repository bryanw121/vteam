import { cityDate, cityDateKey, cityTime } from './cityTime'
import { formatPriceAmount } from './price'
import { FORMAT_LABELS, TOURNAMENT_STATUS_COPY } from '../constants/tournamentCopy'
import { SKILL_LEVEL_LABELS } from '../constants/copy'
import type { Tournament } from '../types'

/**
 * What the tournament page's cover and its When / facts rows say (#623). Pure: dates and times
 * in the city's zone (utils/cityTime), never the device clock, and no countdowns. Before, a
 * finished tournament read "Started · STARTS" and "Reg. closes: Started".
 */
type HeroTournament = Pick<Tournament, 'status' | 'start_date' | 'registration_deadline' | 'max_teams' | 'price' | 'format' | 'skill_levels'>

/** Sign-ups closed once the deadline has passed, even while the row still says published. */
export function tournamentStatusLabel(t: Pick<Tournament, 'status' | 'registration_deadline'>, now: number): string {
  if (t.status === 'published' && t.registration_deadline && Date.parse(t.registration_deadline) <= now) return TOURNAMENT_STATUS_COPY.registration_closed
  return TOURNAMENT_STATUS_COPY[t.status] ?? t.status
}

/** The cover chip: "Tournament · Sign-ups open". */
export function tournamentChip(t: Pick<Tournament, 'status' | 'registration_deadline'>, now: number): string {
  return `Tournament · ${tournamentStatusLabel(t, now)}`
}

const days = (fromKey: string, toKey: string) => Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / 86_400_000)

/**
 * The When row: the day, the start time, and one line under it: "Sign up by Wed, Dec 16" while
 * sign-ups are open, "Finished 13 days ago" once completed, otherwise nothing.
 */
export function tournamentWhen(t: HeroTournament, now: number): { day: string; time: string; line: string | null } {
  const start = new Date(t.start_date)
  const day = cityDate(start)
  const time = cityTime(start)
  if (t.status === 'completed') {
    const n = days(cityDateKey(start), cityDateKey(now))
    return { day, time, line: n <= 0 ? 'Finished today' : n === 1 ? 'Finished yesterday' : `Finished ${n} days ago` }
  }
  if (t.status === 'published' && t.registration_deadline && Date.parse(t.registration_deadline) > now) {
    return { day, time, line: `Sign up by ${cityDate(new Date(t.registration_deadline))}` }
  }
  return { day, time, line: null }
}

export type TournamentFact = { key: string; label: string; tone: 'champion' | 'teams' | 'price' | 'format' | 'level' }

/** The chips under the cover, champion first once there is one. */
export function tournamentFacts(t: HeroTournament, registeredTeams: number, champion: string | null): TournamentFact[] {
  const started = t.status === 'in_progress' || t.status === 'completed'
  const teams = t.max_teams && !started
    ? `${registeredTeams}/${t.max_teams} teams${registeredTeams < t.max_teams ? ` · ${t.max_teams - registeredTeams} left` : ' · full'}`
    : `${registeredTeams} team${registeredTeams === 1 ? '' : 's'}`
  return [
    ...(champion ? [{ key: 'champion', label: `Won by ${champion}`, tone: 'champion' as const }] : []),
    { key: 'teams', label: teams, tone: 'teams' as const },
    ...(t.price > 0 ? [{ key: 'price', label: `$${formatPriceAmount(t.price)} entry`, tone: 'price' as const }] : [{ key: 'price', label: 'Free', tone: 'price' as const }]),
    { key: 'format', label: FORMAT_LABELS[t.format] ?? t.format, tone: 'format' as const },
    ...(t.skill_levels ?? []).map(s => ({ key: `level-${s}`, label: SKILL_LEVEL_LABELS[s as keyof typeof SKILL_LEVEL_LABELS] ?? s, tone: 'level' as const })),
  ]
}
