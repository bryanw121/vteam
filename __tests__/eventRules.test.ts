import {
  cheerTap, courtQueueFromRow, courtQueueRuleName, courtQueueTeams, denialReason, isFullAt, isTeamHold, leftPaidToast,
  myTeamSpotFrom, payTarget, recapFrom, splitTeamDraft, spotsLeft, teamSpotsFrom,
} from '../hooks/event/rules'
import { CHEERS_MAX_PER_EVENT } from '../constants'
import type { Cheer, CheerType, CourtQueueState, PaymentHoldRow, PaymentLinkRow, ProfileBrief, TeamPassRow } from '../types'

/** The game page's rules as plain functions (refactor 9/12): outputs and edge cases. */

describe('room in a game', () => {
  it('counts what is left, and a game with no limit has none to count', () => {
    expect([spotsLeft(12, 9), spotsLeft(12, 12), spotsLeft(12, 14), spotsLeft(null, 9), spotsLeft(undefined, 9)]).toEqual([3, 0, 0, null, null])
    expect([isFullAt(12, 11), isFullAt(12, 12), isFullAt(12, 13), isFullAt(null, 99)]).toEqual([false, true, true, false])
  })
  it('a blank reason is no reason', () => {
    expect([denialReason('  full '), denialReason('  '), denialReason(undefined)]).toEqual(['full', null, null])
  })
  it('a spot is on a Team pass only with its hold', () => {
    expect([myTeamSpotFrom(null), myTeamSpotFrom({ pass_hold_id: null, added_by: 'bo' }), myTeamSpotFrom({ pass_hold_id: 'h', added_by: 'bo' })]).toEqual([null, null, 'bo'])
  })
})

it('a team draft splits into players and guests', () => {
  const a = { team: 1, pinned: false }
  expect(splitTeamDraft({ p1: a, g1: a, p2: a }, new Set(['g1']))).toEqual({ players: [['p1', a], ['p2', a]], guests: [['g1', a]] })
})

describe('court queue', () => {
  it('names the rule and counts the teams in the rotation', () => {
    expect([{ kind: 'stay', stayMax: 2 }, { kind: 'stay', stayMax: null }, { kind: 'both_off' }].map(r => courtQueueRuleName(r as never))).toEqual(['stay_2', 'stay_always', 'both_off'])
    expect(courtQueueTeams({ courts: [[1, 2], [3, null]], queue: [4] } as unknown as CourtQueueState)).toBe(4)
  })
  it('no row or an unreadable one is no queue', () => {
    expect([courtQueueFromRow(null), courtQueueFromRow({ state: 'x' } as never)]).toEqual([null, null])
  })
})

describe('a tap on a cheer', () => {
  const type = 'mvp' as CheerType
  const given = (n: number) => Array.from({ length: n }, (_, i) => ({ receiver_id: `r${i}`, cheer_type: type }) as Cheer)
  it('unstages, takes back, stages, and stops at the cap (staged ones count)', () => {
    expect(cheerTap([{ receiverId: 'a', cheerType: type }], [], 'a', type)).toBe('unstage')
    expect(cheerTap([], given(1), 'r0', type)).toBe('revoke')
    expect(cheerTap([], given(CHEERS_MAX_PER_EVENT - 1), 'a', type)).toBe('stage')
    expect(cheerTap([{ receiverId: 'b', cheerType: type }], given(CHEERS_MAX_PER_EVENT - 1), 'a', type)).toBe('full')
  })
})

describe('pay to join', () => {
  const hold = (over: Partial<PaymentHoldRow>) => ({ spots: 6, released_at: null, left_at: null, ...over }) as PaymentHoldRow
  it('is for a team while a hold for more than one spot is live', () => {
    expect([undefined, hold({}), hold({ spots: 1 }), hold({ released_at: 'x' }), hold({ left_at: 'x' })].map(isTeamHold)).toEqual([false, true, false, false, false])
  })
  it('a team pays the Team pass, everyone else the product', () => {
    const link = { price_cents: 1200, product_url: 'p' } as PaymentLinkRow
    const team = { price_cents: 6000, product_url: 't' } as TeamPassRow
    expect(payTarget(link, team, true)).toEqual({ priceCents: 6000, productUrl: 't' })
    expect(payTarget(link, team, false)).toEqual({ priceCents: 1200, productUrl: 'p' })
    expect(payTarget(link, null, true)).toEqual({ priceCents: 1200, productUrl: 'p' })
    expect(payTarget(null, null, false)).toEqual({ priceCents: null, productUrl: null })
  })
  it('lists players before names, by first name, username, then "Player"', () => {
    const p = (o: Partial<ProfileBrief>) => o as ProfileBrief
    expect(teamSpotsFrom(
      [{ user_id: 'a', profiles: p({ first_name: 'Ana' }) }, { user_id: 'b', profiles: p({ first_name: null as never, username: 'bo' }) }, { user_id: 'c', profiles: null }],
      [{ id: 'g', first_name: 'Open spot' }],
    ).map(s => `${s.kind}:${s.id}:${s.first_name}`)).toEqual(['player:a:Ana', 'player:b:bo', 'player:c:Player', 'name:g:Open spot'])
  })
  it('says what leaving gave back', () => {
    expect(leftPaidToast('credit', 1, 'Bo')?.variant).toBe('success')
    expect(leftPaidToast('credit', 3, 'Bo')?.message).toContain('3')
    expect(leftPaidToast('credit', 0, 'Bo')).toBeNull()
    expect(leftPaidToast('refund', 0, 'Bo')).toEqual({ variant: 'info', message: expect.stringContaining('Bo') })
  })
})

it('the recap: no points yet is null, and this game always counts', () => {
  expect(recapFrom([], null, null)).toEqual({ pointsPaid: null, cheers: 0, gamesThisYear: 1 })
  expect(recapFrom([{ amount: 2 }, { amount: -2 }], 3, 8)).toEqual({ pointsPaid: 0, cheers: 3, gamesThisYear: 8 })
})
