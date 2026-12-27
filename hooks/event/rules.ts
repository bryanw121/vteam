import { CHEERS_MAX_PER_EVENT } from '../../constants'
import { REFUND_COPY } from '../../constants/payCopy'
import { parseQueueState, ruleFromColumns } from '../../utils/courtQueue'
import type {
  Cheer, CheerType, CourtQueue, CourtQueueRule, CourtQueueState, GameRemoval, MyGameRecap, PaymentHoldRow, PaymentLinkRow,
  LateMinutes, PendingCheer, ProfileBrief, RefundChoice, TeamAssignment, TeamPassRow, TeamSpot,
} from '../../types'

/**
 * The game page's rules, as plain functions (no React, no Supabase). Who is in and what Join offers
 * are in derive.ts, the pay-to-join clock in utils/payToJoin.ts, the court rotation in
 * utils/courtQueue.ts; these are the ones that sat inside the hooks (refactor 9/12).
 */

// ─── Who is in ────────────────────────────────────────────────────────────────

/** Spots left, never below 0; null when the game has no limit. */
export function spotsLeft(max: number | null | undefined, taken: number): number | null {
  return max ? Math.max(0, max - taken) : null
}

/** Whether a game is at its limit (a game without one never is). */
export function isFullAt(max: number | null | undefined, taken: number): boolean {
  return max ? taken >= max : false
}

/** A host's note to a player they turned down: trimmed, and null when empty. */
export function denialReason(reason: string | undefined): string | null {
  return (reason ?? '').trim() || null
}

/** Who added the viewer, when their spot is on that person's Team pass. */
export function myTeamSpotFrom(row: { pass_hold_id: string | null; added_by: string | null } | null): string | null {
  return row?.pass_hold_id ? row.added_by : null
}

// ─── Calling a game off ───────────────────────────────────────────────────────

/**
 * What the host's ⋯ menu offers. 'cancel': someone else is on the game. 'delete': nobody is. null: it's
 * cancelled already, or it has started with others on it (it stays in their history). A guess from what the
 * page has loaded, for the wording; the server decides (cancel_event), since it also knows who paid and left.
 */
export function gameRemoval(g: {
  cancelled: boolean; startsAtMs: number; userId: string | null; hostId: string | null
  playerIds: string[]; guestAdders: string[]; cohostIds: string[]
}, now: number = Date.now()): GameRemoval | null {
  // Only the host may (the DELETE policy on events): a co-host isn't offered what would be refused.
  if (g.cancelled || !g.userId || g.userId !== g.hostId) return null
  const others = [...g.playerIds, ...g.guestAdders, ...g.cohostIds].some(id => !!id && id !== g.userId)
  if (!others) return 'delete'
  return now >= g.startsAtMs ? null : 'cancel'
}

/** Words only someone who builds the app would write; the server's own errors are full of them. */
const DATABASE_WORDS = /supabase|\bsql\b|\brpc\b|\brls\b|polic(y|ies)|schema|relation|constraint|violates|permission denied|function|column|\bjwt\b/i

/** A server message a player can read, or null when it's the database talking. */
export function playersWords(message: string | undefined): string | null {
  return message && !DATABASE_WORDS.test(message) ? message : null
}

// ─── Teams ────────────────────────────────────────────────────────────────────

/** A team draft is keyed by player or guest id: the two are saved in different tables. */
export function splitTeamDraft(draft: Record<string, TeamAssignment>, guestIds: Set<string>) {
  const entries = Object.entries(draft)
  return {
    players: entries.filter(([k]) => !guestIds.has(k)),
    guests: entries.filter(([k]) => guestIds.has(k)),
  }
}

// ─── Court queue ──────────────────────────────────────────────────────────────

export type CourtQueueRow = {
  event_id: string; rule: string; stay_max: number | null; state: unknown; version: number; ended_at: string | null; updated_at: string
}

/** A saved row as the app uses it; null when it isn't a readable queue. */
export function courtQueueFromRow(row: CourtQueueRow | null | undefined): CourtQueue | null {
  if (!row) return null
  const state = parseQueueState(row.state)
  if (!state) return null
  return {
    eventId: row.event_id,
    rule: ruleFromColumns(row.rule, row.stay_max),
    state,
    version: row.version,
    ended: row.ended_at !== null,
    updatedAt: row.updated_at,
  }
}

/** The rule's name in the metrics: `stay_2`, `stay_always`, `both_off`. */
export function courtQueueRuleName(rule: CourtQueueRule): string {
  return rule.kind === 'both_off' ? 'both_off' : rule.stayMax === null ? 'stay_always' : `stay_${rule.stayMax}`
}

/** Teams in the rotation: on a court or in the line. */
export function courtQueueTeams(state: CourtQueueState): number {
  return state.courts.flat().filter(Boolean).length + state.queue.length
}

// ─── Cheers ───────────────────────────────────────────────────────────────────

export const isCheer = (k: Cheer, receiverId: string, cheerType: CheerType) =>
  k.receiver_id === receiverId && k.cheer_type === cheerType

/** What a tap on a cheer does: staged → unstage; sent → take back; else stage, up to the cap. */
export function cheerTap(pending: PendingCheer[], given: Cheer[], receiverId: string, cheerType: CheerType): 'unstage' | 'revoke' | 'stage' | 'full' {
  if (pending.some(p => p.receiverId === receiverId && p.cheerType === cheerType)) return 'unstage'
  if (given.some(k => isCheer(k, receiverId, cheerType))) return 'revoke'
  return given.length + pending.length < CHEERS_MAX_PER_EVENT ? 'stage' : 'full'
}

// ─── Pay to join ──────────────────────────────────────────────────────────────

/** A live hold for more than one spot: the viewer is paying for a team. */
export function isTeamHold(hold: PaymentHoldRow | null | undefined): boolean {
  return (hold?.spots ?? 1) > 1 && !hold?.released_at && !hold?.left_at
}

/** What the viewer pays and where: the Team pass while they hold a team, else the game's product. */
export function payTarget(link: PaymentLinkRow | null | undefined, team: TeamPassRow | null | undefined, isTeam: boolean) {
  const product = isTeam && team ? team : link
  return { priceCents: product?.price_cents ?? null, productUrl: product?.product_url ?? null }
}

/** A team's spots: VTeam players first, then names and open spots, each in the order given. */
export function teamSpotsFrom(
  players: { user_id: string; profiles: ProfileBrief | null }[],
  names: { id: string; first_name: string }[],
): TeamSpot[] {
  return [
    ...players.map(p => ({ id: p.user_id, first_name: p.profiles?.first_name ?? p.profiles?.username ?? 'Player', kind: 'player' as const, player: p.profiles })),
    ...names.map(g => ({ ...g, kind: 'name' as const })),
  ]
}

/** What to say after leaving a paid game; null when there is nothing to add. */
export function leftPaidToast(choice: RefundChoice, credits: number, hostName: string): { variant: 'success' | 'info'; message: string } | null {
  if (choice === 'credit' && credits === 1) return { variant: 'success', message: REFUND_COPY.leftCredit }
  if (choice === 'credit' && credits > 1) return { variant: 'success', message: REFUND_COPY.leftCredits(credits) }
  if (choice === 'refund') return { variant: 'info', message: REFUND_COPY.leftAsked(hostName) }
  return null
}

// ─── After the game ───────────────────────────────────────────────────────────

/** "Your game": points paid (null until they are), cheers, and games this year (this one counts). */
export function recapFrom(points: { amount: number }[], cheers: number | null, games: number | null): MyGameRecap {
  return {
    pointsPaid: points.length ? points.reduce((n, p) => n + p.amount, 0) : null,
    cheers: cheers ?? 0,
    gamesThisYear: Math.max(1, games ?? 0),
  }
}

// ─── Running late (#800) ─────────────────────────────────────────────────────

/** The minutes a player can say they're late by (the server's check constraint). */
export const LATE_MINUTES: readonly LateMinutes[] = [5, 10, 15, 30]
/** From 2 hours before the start (the server's window)... */
export const LATE_OPENS_BEFORE_MS = 2 * 60 * 60 * 1000
/** ...to 30 minutes after it. */
export const LATE_CLOSES_AFTER_MS = 30 * 60 * 1000

/** Whether the viewer may say they're running late: going, not the host, not cancelled, in the window. */
export function canSayLate(o: { startMs: number; cancelled: boolean; isAttending: boolean; isCreator: boolean; now: number }): boolean {
  if (o.cancelled || !o.isAttending || o.isCreator) return false
  return o.now >= o.startMs - LATE_OPENS_BEFORE_MS && o.now <= o.startMs + LATE_CLOSES_AFTER_MS
}

/**
 * The minutes to show on a player's roster card, or null: only once they said it and only until 30
 * minutes after they said they'd arrive (start + minutes + 30), so yesterday's note never lingers.
 */
export function shownLateMinutes(row: { late_minutes?: number | null; late_at?: string | null }, startMs: number, now: number): number | null {
  const m = row.late_minutes
  if (!m || !row.late_at) return null
  if (now < startMs - LATE_OPENS_BEFORE_MS || now > startMs + (m + 30) * 60 * 1000) return null
  return m
}

/** user id → minutes late, for every attending row that shows one. */
export function lateMinutesByUser(rows: { user_id: string; late_minutes?: number | null; late_at?: string | null }[], startMs: number, now: number): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of rows) {
    const m = shownLateMinutes(r, startMs, now)
    if (m !== null) out.set(r.user_id, m)
  }
  return out
}
