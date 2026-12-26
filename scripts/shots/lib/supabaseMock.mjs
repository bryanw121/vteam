/**
 * Answers every Supabase request a page makes, from fixtures, with Playwright
 * `page.route` (and `routeWebSocket` for Realtime). Nothing reaches the network:
 * requests to any other host are aborted, so a capture is the same every run.
 *
 * - /rest/v1/<table>       fake PostgREST (lib/postgrest.mjs), with the pay-to-join triggers (lib/paymentTriggers.mjs)
 * - /rest/v1/rpc/<fn>      the app's RPCs below; unknown ones answer []
 * - /auth/v1/*             a signed-in user or a signed-out 401
 * - /functions/v1/*        {} (places-proxy gets an empty prediction list)
 * - /storage/v1/*          uploads succeed; object reads get a 1x1 PNG
 * - /realtime/v1/websocket joins succeed, nothing is ever pushed
 * - <app>/api/forecast      the weather proxy (#165): a fake NWS hourly series (fixtures/forecast.mjs)
 * - <app>/api/where         the nearest covered city (#339): always Austin
 * - <app>/api/startup       gone since #324; builds before it (the upgrade check's base) get a 404 and read Supabase
 */
import { createDb } from './postgrest.mjs'
import { buildFixtures, IDS, VIEWS, ME } from '../fixtures/index.mjs'
import { PEOPLE } from '../fixtures/people.mjs'
import { buildForecast } from '../fixtures/forecast.mjs'
import { metricsRpc } from '../fixtures/metrics.mjs'
import { afterAttendeesWrite, attendingKeys } from './paymentTriggers.mjs'

export const MOCK_SUPABASE_URL = 'https://shotsmock.supabase.co'
export const MOCK_ANON_KEY = 'shots-mock-anon-key'
/** supabase-js: `sb-<first label of the host>-auth-token`, kept in localStorage on web (AsyncStorage). */
export const AUTH_STORAGE_KEY = `sb-${new URL(MOCK_SUPABASE_URL).hostname.split('.')[0]}-auth-token`

const PNG_1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64')

function b64url(o) { return Buffer.from(JSON.stringify(o)).toString('base64url') }

export function fakeSession(now) {
  const me = PEOPLE.find(p => p.id === ME)
  const exp = Math.floor(now.getTime() / 1000) + 3600 * 24 * 365
  const user = {
    id: ME, aud: 'authenticated', role: 'authenticated', email: `${me.username}@example.com`, email_confirmed_at: new Date(now.getTime() - 864e5 * 200).toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { username: me.username }, identities: [],
    created_at: new Date(now.getTime() - 864e5 * 200).toISOString(), updated_at: now.toISOString(),
  }
  const access_token = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: ME, role: 'authenticated', aud: 'authenticated', exp, email: user.email })}.c2hvdHM`
  return { access_token, refresh_token: 'shots-refresh-token', token_type: 'bearer', expires_in: exp - Math.floor(now.getTime() / 1000), expires_at: exp, user }
}

const FEED_EVENT_SELECT = 'id, created_by, club_id, title, location, event_date, duration_minutes, max_attendees, created_at, price, requires_approval, surface, latitude, longitude, profiles!events_created_by_fkey(id, username, first_name, last_name, avatar_url), event_attendees_attending(count), event_guests_attending(count), event_attendees_waitlisted(count), event_tags(tag_id, tags(id, name, category, display_order)), clubs(id, name, avatar_url, colors, color_layout)'
const FEED_TOURNAMENT_SELECT = 'id, created_by, club_id, title, location, start_date, max_teams, price, skill_levels, status, created_at, profiles!tournaments_created_by_fkey(id, username, first_name, last_name, avatar_url), clubs!tournaments_club_id_fkey(id, name, avatar_url)'
const FEED_EXTERNAL_SELECT = 'id, source_id, region, title, venue, city, surface, session_type, level, price, starts_at, ends_at, signup_url, signup_label, note, verified_at, latitude, longitude'

function rpcHandlers(db, signedIn, now) {
  const nowMs = new Date(now ?? Date.now()).getTime()
  const profile = id => db.rowsOf('profiles').find(p => p.id === id) ?? {}
  const previews = eventIds => {
    const set = new Set(eventIds)
    const byEvent = new Map()
    for (const a of db.rowsOf('event_attendees').filter(a => a.status === 'attending' && set.has(a.event_id)).sort((x, y) => (x.joined_at < y.joined_at ? -1 : 1))) {
      const list = byEvent.get(a.event_id) ?? []
      if (list.length < 3) list.push(a)
      byEvent.set(a.event_id, list)
    }
    return [...byEvent.values()].flat().map(a => {
      const p = profile(a.user_id)
      return { event_id: a.event_id, user_id: a.user_id, username: p.username, first_name: p.first_name, last_name: p.last_name, avatar_url: p.avatar_url }
    })
  }
  const myConversations = () => {
    const mine = db.rowsOf('conversation_members').filter(m => m.user_id === ME)
    return mine.map(m => {
      const conv = db.rowsOf('conversations').find(c => c.id === m.conversation_id)
      const msgs = db.rowsOf('messages').filter(x => x.conversation_id === conv.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
      const last = msgs[msgs.length - 1]
      const sender = last ? profile(last.sender_id) : {}
      const other = conv.type === 'dm' ? db.rowsOf('conversation_members').find(x => x.conversation_id === conv.id && x.user_id !== ME) : null
      const op = other ? profile(other.user_id) : {}
      const club = conv.club_id ? db.rowsOf('clubs').find(c => c.id === conv.club_id) : null
      return {
        conversation_id: conv.id, type: conv.type, club_id: conv.club_id, created_at: conv.created_at,
        club_name: club?.name ?? null, club_avatar_url: club?.avatar_url ?? null,
        last_message_id: last?.id ?? null, last_message_content: last?.content ?? null, last_message_image_url: last?.image_url ?? null,
        last_message_at: last?.created_at ?? null, last_message_deleted_at: last?.deleted_at ?? null,
        last_sender_id: last?.sender_id ?? null, last_sender_username: sender.username ?? null, last_sender_first_name: sender.first_name ?? null, last_sender_last_name: sender.last_name ?? null,
        my_last_read_at: m.last_read_at,
        other_user_id: other?.user_id ?? null, other_user_username: op.username ?? null, other_user_first_name: op.first_name ?? null,
        other_user_last_name: op.last_name ?? null, other_user_avatar_url: op.avatar_url ?? null, other_user_selected_border: op.selected_border ?? null,
        unread_count: msgs.filter(x => x.sender_id !== ME && (!m.last_read_at || x.created_at > m.last_read_at)).length,
      }
    }).sort((a, b) => ((b.last_message_at ?? b.created_at) > (a.last_message_at ?? a.created_at) ? 1 : -1))
  }
  return {
    // Go ad-free reads the offer and the viewer's balance (an empty answer crashed the screen).
    get_ad_free_status: () => ({ cost: 100, days: 30, balance: 142, ad_free_until: null }),
    get_feed_span: ({ p_start, p_end, p_external_updated_since }) => {
      const events = db.query('events', new URLSearchParams([
        ['select', signedIn ? `${FEED_EVENT_SELECT}, my_attendance:event_attendees(user_id, status)` : FEED_EVENT_SELECT],
        ['event_date', `gte.${p_start}`], ['event_date', `lt.${p_end}`], ['cancelled_at', 'is.null'], ['order', 'event_date.asc'],
        ...(signedIn ? [['my_attendance.user_id', `eq.${ME}`]] : []),
      ])).rows
      const tournaments = db.query('tournaments', new URLSearchParams([
        ['select', FEED_TOURNAMENT_SELECT], ['start_date', `gte.${p_start}`], ['start_date', `lt.${p_end}`],
        ['status', 'not.in.(draft,cancelled)'], ['order', 'start_date.asc'],
      ])).rows
      const external = db.query('external_sessions', new URLSearchParams([
        ['select', FEED_EXTERNAL_SELECT], ['starts_at', `gte.${p_start}`], ['starts_at', `lt.${p_end}`], ['canceled', 'is.false'],
        ...(p_external_updated_since ? [['updated_at', `gte.${p_external_updated_since}`]] : []), ['order', 'starts_at.asc'],
      ])).rows
      return { events, tournaments, external, previews: previews(events.map(e => e.id)) }
    },
    // Search (#176): plain substring matching over the fixtures (the real one adds typo tolerance).
    search_feed: ({ q, scope = 'upcoming' }) => {
      const needle = String(q ?? '').trim().toLowerCase()
      const has = v => typeof v === 'string' && v.toLowerCase().includes(needle)
      const nowIso = new Date(nowMs).toISOString()
      const name = p => [p?.first_name, p?.last_name].filter(Boolean).join(' ')
      const events = db.rowsOf('events').filter(e => !e.cancelled_at)
      if (scope === 'mine_past') {
        if (!signedIn) return { events: [], external: [], hosts: [], clubs: [] }
        const mine = new Set(db.rowsOf('event_attendees').filter(a => a.user_id === ME && a.status === 'attending').map(a => a.event_id))
        return { events: events.filter(e => mine.has(e.id) && e.event_date < nowIso && (has(e.title) || has(e.location))).map(e => e.id).slice(0, 20), external: [], hosts: [], clubs: [] }
      }
      const upcoming = events.filter(e => e.event_date >= nowIso)
      const hostIds = [...new Set(upcoming.map(e => e.created_by).filter(Boolean))]
      return {
        events: upcoming.filter(e => has(e.title) || has(e.location) || has(name(profile(e.created_by))) || has(profile(e.created_by)?.username)).map(e => e.id).slice(0, 20),
        external: db.rowsOf('external_sessions').filter(x => !x.canceled && x.starts_at >= nowIso && (has(x.title) || has(x.venue))).slice(0, 20),
        hosts: hostIds.map(profile).filter(p => p && (has(name(p)) || has(p.username)))
          .map(p => ({ id: p.id, username: p.username, first_name: p.first_name, last_name: p.last_name, avatar_url: p.avatar_url, upcoming: upcoming.filter(e => e.created_by === p.id).length })),
        clubs: db.rowsOf('clubs').filter(c => has(c.name) || has(c.location_name))
          .map(c => ({ id: c.id, name: c.name, avatar_url: c.avatar_url, location_name: c.location_name, membership_type: c.membership_type, members: db.rowsOf('club_members').filter(m => m.club_id === c.id).length })),
      }
    },
    // Players by name, signed in only (New message, Send game, Search).
    search_members: ({ p_query, p_limit = 10 }) => {
      const needle = String(p_query ?? '').trim().toLowerCase()
      if (!signedIn || !needle) return []
      return db.rowsOf('profiles').filter(p => [p.username, p.first_name, p.last_name].some(v => v?.toLowerCase().includes(needle)))
        .sort((a, b) => a.username.localeCompare(b.username)).slice(0, p_limit)
        .map(({ id, username, first_name, last_name, avatar_url, selected_border, position, skill_level, created_at }) => ({ id, username, first_name, last_name, avatar_url, selected_border, position, skill_level, created_at }))
    },
    get_event_card_attendee_previews: ({ p_event_ids }) => previews(p_event_ids ?? []),
    // Played with (#442): people from the viewer's finished fixture games, most games together first.
    get_played_with: ({ p_event_id, p_limit = 8 }) => {
      if (!signedIn) return []
      const nowIso = new Date(nowMs).toISOString()
      const attending = db.rowsOf('event_attendees').filter(a => a.status === 'attending' && !a.no_show)
      const mine = new Set(attending.filter(a => a.user_id === ME).map(a => a.event_id))
      const games = db.rowsOf('events').filter(e => mine.has(e.id) && !e.cancelled_at && e.event_date < nowIso && (!p_event_id || e.id === p_event_id))
      const together = new Map()
      for (const g of games) for (const a of attending.filter(x => x.event_id === g.id && x.user_id !== ME)) {
        const t = together.get(a.user_id) ?? { n: 0, last: '' }
        together.set(a.user_id, { n: t.n + 1, last: g.event_date > t.last ? g.event_date : t.last })
      }
      return [...together].map(([user_id, t]) => {
        const p = profile(user_id) ?? {}
        return { user_id, username: p.username, first_name: p.first_name, last_name: p.last_name, avatar_url: p.avatar_url, selected_border: p.selected_border ?? null, games_together: t.n, last_played_at: t.last.replace('Z', ''), request_pending: false }
      }).sort((a, b) => b.games_together - a.games_together || b.last_played_at.localeCompare(a.last_played_at)).slice(0, p_limit)
    },
    program_free_agent_counts: ({ p_ids }) => {
      const counts = new Map()
      for (const f of db.rowsOf('program_free_agents')) if ((p_ids ?? []).includes(f.program_id)) counts.set(f.program_id, (counts.get(f.program_id) ?? 0) + 1)
      return [...counts].map(([program_id, n]) => ({ program_id, n }))
    },
    get_my_conversations: () => (signedIn ? myConversations() : []),
    get_chat_unread_count: () => (signedIn ? myConversations().reduce((n, c) => n + c.unread_count, 0) : 0),
    find_or_create_dm: ({ other_user_id }) => {
      const dm = myConversations().find(c => c.type === 'dm' && c.other_user_id === other_user_id)
      return dm?.conversation_id ?? null
    },
    get_email_by_username: ({ p_username }) => `${p_username}@example.com`,
    is_club_owner: ({ p_club_id }) => db.rowsOf('club_members').some(m => m.club_id === p_club_id && m.user_id === ME && m.role === 'owner'),
    is_conversation_member: ({ conv_id }) => db.rowsOf('conversation_members').some(m => m.conversation_id === conv_id && m.user_id === ME),
    // What to bring (#256): coverage for everyone, names for signed-in viewers; claims and releases change the fixture rows.
    get_event_bring_list: ({ p_event_id }) => db.rowsOf('event_bring_items').filter(i => i.event_id === p_event_id)
      .sort((a, b) => a.position - b.position)
      .map(i => {
        const claims = db.rowsOf('event_bring_claims').filter(c => c.item_id === i.id)
        return {
          ...i, claimed: claims.reduce((n, c) => n + c.quantity, 0),
          claimers: signedIn ? claims.map(c => { const p = profile(c.user_id); return { user_id: c.user_id, quantity: c.quantity, username: p.username, first_name: p.first_name, last_name: p.last_name, avatar_url: p.avatar_url } }) : [],
        }
      }),
    claim_bring_item: ({ p_item_id, p_quantity }) => {
      const i = db.rowsOf('event_bring_items').find(x => x.id === p_item_id)
      const claims = db.rowsOf('event_bring_claims')
      const others = claims.filter(c => c.item_id === p_item_id && c.user_id !== ME).reduce((n, c) => n + c.quantity, 0)
      const take = Math.min(p_quantity ?? 1, (i?.quantity ?? 0) - others)
      if (take < 1) return null
      const mine = claims.find(c => c.item_id === p_item_id && c.user_id === ME)
      if (mine) mine.quantity = take
      else claims.push({ item_id: p_item_id, event_id: i.event_id, user_id: ME, quantity: take, created_at: new Date(nowMs).toISOString() })
      return take
    },
    release_bring_item: ({ p_item_id }) => {
      const claims = db.rowsOf('event_bring_claims')
      const k = claims.findIndex(c => c.item_id === p_item_id && c.user_id === ME)
      if (k >= 0) claims.splice(k, 1)
      return null
    },
    save_event_bring_items: () => null,
    notification_pref_enabled: () => true,
    // Profile awards any badges earned since the last visit (#783: declared; the fixtures have none new).
    award_my_badges: () => [],
    // Saves the read like the real RPC (server clock: the fixture "now", or later), so a recount agrees (#146).
    mark_conversation_read: ({ p_conversation_id }) => {
      const m = db.rowsOf('conversation_members').find(x => x.conversation_id === p_conversation_id && x.user_id === ME)
      if (m) m.last_read_at = new Date(Math.max(nowMs, Date.now())).toISOString()
      return null
    },
    mark_all_conversations_read: () => {
      const unread = new Set(myConversations().filter(c => c.unread_count > 0).map(c => c.conversation_id))
      const at = new Date(Math.max(nowMs, Date.now())).toISOString()
      for (const m of db.rowsOf('conversation_members')) if (m.user_id === ME && unread.has(m.conversation_id)) m.last_read_at = at
      return unread.size
    },
    mark_notification_read: () => null,
    // The public tournament page (#282): `shared` mirrors the upcoming tournament, as the real function would answer.
    get_public_tournament: ({ p_id } = {}) => {
      if (p_id !== IDS.tournament.shared) return null
      const src = IDS.tournament.upcoming
      const t = db.rowsOf('tournaments').find(r => r.id === src)
      if (!t) return null
      const club = db.rowsOf('clubs').find(c => c.id === t.club_id)
      const name = id => { const p = profile(id); return [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username || 'Player' }
      const teams = db.rowsOf('tournament_teams').filter(r => r.tournament_id === src)
      const pools = db.rowsOf('tournament_pools').filter(r => r.tournament_id === src)
      return {
        id: p_id, title: t.title, status: t.status, start_date: t.start_date, location: t.location, format: t.format, bracket_type: t.bracket_type,
        price: t.price, registration_deadline: t.registration_deadline, max_teams: t.max_teams, description: t.description, skill_levels: t.skill_levels,
        min_roster_size: t.min_roster_size, max_roster_size: t.max_roster_size, teams_advance_per_pool: t.teams_advance_per_pool, has_refs: t.has_refs,
        schedule_published: t.schedule_published,
        club: club ? { id: club.id, name: club.name } : null,
        teams: teams.map(tm => ({
          id: tm.id, name: tm.name, seed: tm.seed,
          players: db.rowsOf('tournament_team_members').filter(m => m.team_id === tm.id).map(m => ({ id: m.user_id, name: name(m.user_id), captain: m.is_captain })),
        })),
        pools: pools.map(pl => ({ id: pl.id, name: pl.name, display_order: pl.display_order, team_ids: db.rowsOf('tournament_pool_teams').filter(x => x.pool_id === pl.id).map(x => x.team_id) })),
        matches: db.rowsOf('tournament_matches').filter(m => m.tournament_id === src).map(m => ({
          id: m.id, stage: m.stage, round: m.round, match_number: m.match_number, bracket_round_name: m.bracket_round_name ?? null,
          is_losers_bracket: !!m.is_losers_bracket, pool_id: m.pool_id ?? null, court: m.court ?? null, scheduled_at: m.scheduled_at ?? null, status: m.status,
          team_a_id: m.team_a_id, team_b_id: m.team_b_id, winner_id: m.winner_id ?? null, ref_team_id: m.ref_team_id ?? null,
          sets: db.rowsOf('tournament_sets').filter(x => x.match_id === m.id).sort((a, b) => a.set_number - b.set_number).map(x => [x.team_a_score, x.team_b_score]),
        })),
        built_at: new Date(nowMs).toISOString(),
      }
    },
    mark_all_notifications_read: () => null,
    // The signed-in fixture viewer is an admin, so Profile shows Admin metrics and its screens have data.
    ...(signedIn ? metricsRpc(now) : { current_user_is_admin: () => false }),
    // Refund credit (#454): the fixture viewer has none, so screens show the paid flow.
    my_credit_for_event: () => 0,
    my_payment_credits: () => [],
    my_credit_expiry_for_event: () => [],
    // Open credits at the viewer's store (Dec 5 2026): Settings → Payments' host list.
    store_open_credits: () => ({
      price_cents: 1200,
      players: [
        { user_id: 'f0000000-0000-4000-8000-000000000101', name: 'Kai M', credits: 1, value_cents: 1200, next_expires_at: new Date(nowMs + 20 * 86_400_000).toISOString(), expiring_soon: 1 },
        { user_id: 'f0000000-0000-4000-8000-000000000102', name: 'Amy L', credits: 3, value_cents: 3300, next_expires_at: new Date(nowMs + 28 * 86_400_000).toISOString(), expiring_soon: 2 },
        { user_id: 'f0000000-0000-4000-8000-000000000103', name: 'Priya S', credits: 2, value_cents: 2400, next_expires_at: new Date(nowMs + 180 * 86_400_000).toISOString(), expiring_soon: 0 },
      ],
    }),
  }
}

/**
 * Install the mock on a page. `signedIn` seeds a session into localStorage
 * before any script runs. `seenIds` (banner/tour ids) are marked seen on the
 * device and the account. Returns the in-memory db and a log of unhandled calls.
 */
export async function installSupabaseMock(page, { now, signedIn, seenIds = [], relationships = [], log = null }) {
  const fixtures = buildFixtures(now)
  fixtures.user_settings = fixtures.user_settings.map(s => ({ ...s, seen_banners: [...new Set([...s.seen_banners, ...seenIds])] }))
  const db = createDb({ tables: fixtures, views: VIEWS, relationships })
  const rpc = rpcHandlers(db, signedIn, now)
  const session = fakeSession(now)
  const misses = new Set()
  const startedAt = Date.now()

  await page.addInitScript(({ key, session, seen }) => {
    try {
      if (session) localStorage.setItem(key, JSON.stringify(session))
      else localStorage.removeItem(key)
      localStorage.setItem('vteam.seenBanners', JSON.stringify(seen))
    } catch { /* storage blocked: banners may show */ }
  }, { key: AUTH_STORAGE_KEY, session: signedIn ? session : null, seen: seenIds })

  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS',
    'access-control-expose-headers': 'content-range, x-total-count',
  }
  const json = (route, status, body, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers: { ...cors, ...headers }, body: body === undefined ? '' : JSON.stringify(body) })

  // Everything that is neither the local server nor Supabase: abort (fonts are bundled; maps, Sentry, avatars from elsewhere are not needed).
  await page.route(url => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(url.href) && !url.href.startsWith(MOCK_SUPABASE_URL) && !url.href.startsWith('data:') && !url.href.startsWith('blob:'), route => route.abort())

  // The weather proxy (api/forecast.ts) is a Vercel function the static server doesn't have.
  await page.route(url => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/api\/forecast\b/.test(url.href), route => {
    const url = new URL(route.request().url())
    const lat = Number(url.searchParams.get('lat'))
    const lng = Number(url.searchParams.get('lng'))
    if (log) log.push(`GET /api/forecast${url.search}`)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return route.fulfill({ status: 400 })
    return json(route, 200, buildForecast(now, lat, lng))
  })

  // The nearest-city lookup (api/where.ts, #339) is a Vercel function too: answer as Vercel would
  // for a viewer in Austin. Not logged: it is a call to the app's own host, not a database read.
  await page.route(url => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/api\/where\b/.test(url.href), route => json(route, 200, { region: 'austin' }))

  // Builds before #324 still ask for the startup config at /api/startup (the upgrade check
  // opens the base branch's export): answer 404 so they read Supabase at once, deterministically.
  await page.route(url => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/api\/startup\b/.test(url.href), route => {
    if (log) log.push('GET /api/startup (404)')
    return route.fulfill({ status: 404 })
  })

  await page.route(`${MOCK_SUPABASE_URL}/**`, async route => {
    const req = route.request()
    const method = req.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const url = new URL(req.url())
    const path = url.pathname
    const headers = req.headers()
    const prefer = headers['prefer'] ?? ''
    const parseBody = () => { try { return req.postData() ? JSON.parse(req.postData()) : null } catch { return null } }
    try {
      if (path.startsWith('/rest/v1/rpc/')) {
        const fn = path.slice('/rest/v1/rpc/'.length)
        const args = method === 'GET' ? Object.fromEntries(url.searchParams) : parseBody() ?? {}
        if (!rpc[fn]) { misses.add(`rpc ${fn}`); return json(route, 200, []) }
        return json(route, 200, rpc[fn](args))
      }
      if (path.startsWith('/rest/v1/')) {
        const table = path.slice('/rest/v1/'.length)
        if (!(table in fixtures) && !VIEWS[table]) misses.add(`table ${table}`)
        if (method === 'GET' || method === 'HEAD') {
          const { rows, total, offset } = db.query(table, url.searchParams)
          const range = rows.length ? `${offset}-${offset + rows.length - 1}/${total}` : `*/${total}`
          const extra = { 'content-range': /count=/.test(prefer) ? range : range.replace(/\/\d+$/, '/*') }
          if (method === 'HEAD') return route.fulfill({ status: 200, headers: { ...cors, ...extra } })
          if ((headers['accept'] ?? '').includes('vnd.pgrst.object')) {
            if (rows.length !== 1) return json(route, 406, { code: 'PGRST116', details: `The result contains ${rows.length} rows`, hint: null, message: 'JSON object requested, multiple (or no) rows returned' })
            return json(route, 200, rows[0], extra)
          }
          return json(route, 200, rows, extra)
        }
        // The server's pay-to-join triggers (#669): a paid game's join holds the spot until paid.
        const before = table === 'event_attendees' ? attendingKeys(db) : null
        const { rows } = db.write(method, table, url.searchParams, parseBody(), prefer)
        if (before) afterAttendeesWrite(db, before, new Date(now).getTime() + (Date.now() - startedAt))
        if (rows === null) return route.fulfill({ status: method === 'POST' ? 201 : 204, headers: cors })
        if ((headers['accept'] ?? '').includes('vnd.pgrst.object')) return json(route, method === 'POST' ? 201 : 200, rows[0] ?? null)
        return json(route, method === 'POST' ? 201 : 200, rows)
      }
      if (path.startsWith('/auth/v1/')) {
        const what = path.slice('/auth/v1/'.length)
        if (what === 'user') return signedIn ? json(route, 200, session.user) : json(route, 401, { code: 401, error_code: 'no_authorization', msg: 'No session' })
        if (what === 'token' || what === 'signup' || what === 'verify') return json(route, 200, session)
        if (what === 'logout') return route.fulfill({ status: 204, headers: cors })
        if (what === 'settings') return json(route, 200, { external: { email: true }, disable_signup: false })
        return json(route, 200, {})
      }
      if (path.startsWith('/functions/v1/')) {
        const fn = path.slice('/functions/v1/'.length)
        if (fn.startsWith('places-proxy')) return json(route, 200, { predictions: [], results: [] })
        return json(route, 200, {})
      }
      if (path.startsWith('/storage/v1/')) {
        if (method === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: PNG_1x1 })
        return json(route, 200, { Key: path.replace('/storage/v1/object/', ''), Id: 'shots' })
      }
      misses.add(`other ${path}`)
      return json(route, 200, {})
    } catch (e) {
      misses.add(`error ${method} ${path}: ${e.message}`)
      return json(route, 200, [])
    } finally {
      if (log) log.push(`${method} ${path}${url.search ? '?' + decodeURIComponent(url.search.slice(1)).slice(0, 160) : ''}`)
    }
  })

  // Realtime: accept joins and heartbeats so channels report "subscribed"; never push.
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, ws => {
    ws.onMessage(raw => {
      let m
      try { m = JSON.parse(String(raw)) } catch { return }
      const [joinRef, ref, topic, event, payload] = Array.isArray(m) ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload]
      const reply = response => ws.send(JSON.stringify(Array.isArray(m) ? [joinRef, ref, topic, 'phx_reply', { status: 'ok', response }] : { join_ref: joinRef, ref, topic, event: 'phx_reply', payload: { status: 'ok', response } }))
      if (event === 'phx_join') {
        let n = 1
        const pcs = (payload?.config?.postgres_changes ?? []).map(pc => ({ ...pc, id: n++ }))
        return reply({ postgres_changes: pcs })
      }
      if (ref) reply({})
    })
  })

  return { db, misses }
}
