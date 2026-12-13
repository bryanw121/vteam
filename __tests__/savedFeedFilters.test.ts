import { VIEW } from '../utils/urlViews'
import { cleanHostKey, hostChoices, hostKeysOf, hostsCodec, matchesHosts, searchHostChoices, toggleHost } from '../utils/feedHosts'
import {
  EMPTY_FEED_VIEW, FEED_VIEW_PARAMS, NOT_SAVED_PARAMS, activeSaved, canNotify, defaultFilterName, hasFilters,
  parseSavedFilters, updateSavedFilter, withSavedFilter, withoutSavedFilter,
} from '../utils/savedFeedFilters'
import type { EventWithDetails, FeedViewFilters, SavedFeedFilter } from '../types'

const CLUB = '11111111-1111-4111-8111-111111111111'
const HOST = '22222222-2222-4222-8222-222222222222'
const vteam = (club: string | null) => ({ id: 'e1', club_id: club, created_by: HOST, clubs: club ? { id: club, name: 'ATX Sand Social' } : null, profiles: { first_name: 'Sam', last_name: 'Lee', username: 'sam' } }) as unknown as EventWithDetails
const outside = (venue: string) => ({ id: 'x1', _external: { venue } }) as unknown as EventWithDetails

describe('Club or host filter (#557)', () => {
  it('keys a game by its club, its host, or its venue', () => {
    expect(hostKeysOf(vteam(CLUB))).toEqual([`c:${CLUB}`, `h:${HOST}`])
    expect(hostKeysOf(vteam(null))).toEqual([`h:${HOST}`])
    expect(hostKeysOf(outside('Volleyworld'))).toEqual(['v:volleyworld'])
  })

  it('shows games from any picked club or host; none picked shows everything', () => {
    expect(matchesHosts(vteam(CLUB), [])).toBe(true)
    expect(matchesHosts(vteam(CLUB), [`h:${HOST}`])).toBe(true)
    expect(matchesHosts(vteam(null), [`c:${CLUB}`])).toBe(false)
    expect(matchesHosts(outside('Volleyworld'), ['v:volleyworld', `c:${CLUB}`])).toBe(true)
  })

  it('lists your clubs first, then by games, a club game under its club only', () => {
    const list = hostChoices([vteam(CLUB), vteam(CLUB), vteam(null), outside('Volleyworld'), outside('Volleyworld'), outside('Volleyworld')], [{ id: 'mine', name: 'Qilin VC' }])
    expect(list.map(c => [c.label, c.games])).toEqual([['Qilin VC', 0], ['Volleyworld', 3], ['ATX Sand Social', 2], ['Sam Lee', 1]])
    expect(searchHostChoices(list, 'sand', ['v:volleyworld']).map(c => c.label)).toEqual(['Volleyworld', 'ATX Sand Social'])
  })

  it('the link keeps clean keys only, at most 8', () => {
    expect(hostsCodec.parse(`c:${CLUB},v:Volleyworld,bogus,c:not-a-uuid`)).toEqual([`c:${CLUB}`, 'v:volleyworld'])
    expect(hostsCodec.format([])).toBeUndefined()
    expect(hostsCodec.parse(hostsCodec.format([`c:${CLUB}`, 'v:aces']))).toEqual([`c:${CLUB}`, 'v:aces'])
    expect(hostsCodec.parse(Array.from({ length: 12 }, (_, i) => `v:org${i}`).join(','))).toHaveLength(8)
    expect(cleanHostKey(42)).toBeNull()
    expect(toggleHost(['v:a'], 'v:a')).toEqual([])
  })
})

describe('saved filters (#557)', () => {
  const view: FeedViewFilters = { type: 'open_play', surface: 'sand', hosts: [`c:${CLUB}`], within: '10' }
  const saved: SavedFeedFilter = { id: 's1', name: 'Sand Social', filters: view, notify: false }

  it('bring back every field of the feed view except the day (a new filter field fails here until it is kept)', () => {
    const feedParams = Object.keys(VIEW.feed).filter(k => !(NOT_SAVED_PARAMS as readonly string[]).includes(k)).sort()
    expect(Object.values(FEED_VIEW_PARAMS).sort()).toEqual(feedParams)
    const round = parseSavedFilters(JSON.parse(JSON.stringify([saved])))[0]
    expect(round.filters).toEqual(view)
    expect(Object.keys(round.filters).sort()).toEqual(Object.keys(FEED_VIEW_PARAMS).sort())
  })

  it('names itself from what is picked', () => {
    expect(defaultFilterName({ ...view, within: 'any' }, [{ key: `c:${CLUB}`, label: 'ATX Sand Social', games: 3, mine: true }])).toBe('ATX Sand Social · Sand · Open play')
    expect(defaultFilterName({ ...view, hosts: [] }, [])).toBe('Sand · Open play · 10 mi')
    expect(defaultFilterName({ ...EMPTY_FEED_VIEW, within: '5' }, [], 'km')).toBe('5 km')
    expect(defaultFilterName(EMPTY_FEED_VIEW, [])).toBe('My filter')
  })

  it('knows which is on screen, and only clubs and hosts can notify', () => {
    expect(activeSaved([saved], { ...view, hosts: [...view.hosts] })?.id).toBe('s1')
    expect(activeSaved([saved], EMPTY_FEED_VIEW)).toBeNull()
    expect(hasFilters(EMPTY_FEED_VIEW)).toBe(false)
    expect(hasFilters({ ...EMPTY_FEED_VIEW, within: '25' })).toBe(true)
    // Distance is part of what makes two saved filters the same (#709).
    expect(activeSaved([saved], { ...view, within: 'any' })).toBeNull()
    expect(canNotify(view)).toBe(true)
    expect(canNotify({ ...view, hosts: ['v:volleyworld'] })).toBe(false)
  })

  it('keeps at most 10, replaces the same filters, renames and deletes', () => {
    let list: SavedFeedFilter[] = []
    for (let i = 0; i < 12; i++) list = withSavedFilter(list, { id: `f${i}`, name: `F${i}`, notify: false, filters: { ...EMPTY_FEED_VIEW, hosts: [`v:org${i}`] } })
    expect(list).toHaveLength(10)
    list = withSavedFilter([saved], { ...saved, id: 's2', name: 'Again' })
    expect(list.map(s => s.id)).toEqual(['s2'])
    expect(updateSavedFilter(list, 's2', { name: '  Beach  ', notify: true })[0]).toMatchObject({ name: 'Beach', notify: true })
    expect(withoutSavedFilter(list, 's2')).toEqual([])
  })

  it('drops anything malformed from storage', () => {
    expect(parseSavedFilters('nope')).toEqual([])
    expect(parseSavedFilters([{ id: 1 }, { id: 'a', name: '' }, { id: 'b', name: 'B', filters: { type: 'x', surface: 'mud', hosts: ['bad', 'v:ok'], within: '7' } }]))
      .toEqual([{ id: 'b', name: 'B', notify: false, filters: { type: 'all', surface: 'any', hosts: ['v:ok'], within: 'any' } }])
  })
})
