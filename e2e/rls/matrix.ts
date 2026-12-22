/**
 * Who may read and write every public table (#186): the spec the RLS matrix
 * probes check on beta (e2e/rls.matrix.spec.ts, `api` shard), and that
 * __tests__/rlsMatrix.test.ts keeps complete against types/database.ts.
 *
 * Written from the policies on main (pg_policies), then reviewed by hand: the
 * matrix is the spec, not a dump. A PR that changes a policy changes its row.
 *
 * - `anonSelect`: what a guest (anon key) reads. 'all' = every row (no error),
 *   'some' = a filtered subset (no error; which rows is the feature's business),
 *   'none' = no rows (an empty result, or a permission error).
 * - `anonInsert`: 'none' = an insert must be rejected by RLS or grants (42501).
 *   'allowed' only with a reason; those are never probed (no write may succeed).
 * - `owner`: the column that ties a row to a user, when rows are private to
 *   them. A signed-in stranger (the e2e account) must read none of another
 *   user's rows (`ownRowsOnly`) and must not insert a row in another user's
 *   name (`noInsertAsOther`). Owner-allowed writes stay with the feature specs.
 * - `signedInSelect: 'none'`: service-only tables a signed-in user can't read either.
 * - `insertRejectedBy: 'trigger'`: a BEFORE INSERT trigger rejects the empty
 *   probe row (P0002) before RLS sees it; still a rejection, noted as such.
 * - `anonColumns`: for a table with column-level grants, the columns a guest may
 *   read; the guest read probe selects these instead of `*` (which is refused).
 * - `why`: one line for anything not 'none'.
 */
import type { Database } from '../../types/database'

export type TableName = keyof Database['public']['Tables']

export type RlsExpectation = {
  anonSelect: 'all' | 'some' | 'none'
  anonInsert: 'none' | 'allowed'
  owner?: { column: string; ownRowsOnly: boolean; noInsertAsOther: boolean }
  signedInSelect?: 'none'
  insertRejectedBy?: 'trigger'
  anonColumns?: string
  why?: string
}

export const RLS_MATRIX: Record<TableName, RlsExpectation> = {
  ad_banners: { anonSelect: 'some', anonInsert: 'none', why: 'guests see banners inside their window; admins write' },
  ad_free_passes: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true } },
  app_admins: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'no client access; checked server-side by current_user_is_admin() (#102)' },
  app_config: { anonSelect: 'all', anonInsert: 'none', why: 'min-version gate is read before sign-in' },
  schema_fingerprint_cache: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'saved copy behind schema_fingerprint() (#596); no client grants' },
  applied_migrations: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'migration ledger: written by the migration files, names read through applied_migration_names()' },
  search_terms: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'written only through note_search_term(), read only through admin_search_terms() (#574); no client grants' },
  app_events: { anonSelect: 'none', anonInsert: 'allowed', signedInSelect: 'none', why: 'usage metrics are insert-only for everyone (user_id null or own)' },
  app_events_daily: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only (server jobs)' },
  app_sessions: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'usage metrics: written only by app_heartbeat(), read only by admin functions' },
  app_online_samples: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only (minute job)' },
  app_online_daily: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only (nightly job)' },
  app_events_hourly: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only hourly summary (nightly job)' },
  app_online_hourly: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only hourly summary (nightly job)' },
  alert_config: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only alert settings (ntfy topic)' },
  alert_job_expectations: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only: how long each job may go without a success' },
  alert_state: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only: which alerts are open' },
  export_runs: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only: when the Google export last ran (note_export_run)' },
  metrics_excluded_users: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only list of test accounts; read only by admin_metrics_overview' },
  badge_art: { anonSelect: 'all', anonInsert: 'none', anonColumns: 'badge_type, tier, image_url, generated_at', why: 'generated badge art shows on public profiles; prompt and model are not granted; written only by the generate-badge-art function (#10)' },
  blocked_terms: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only word list behind text_is_objectionable(); no policies' },
  chat_silences: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true } },
  cheers: { anonSelect: 'all', anonInsert: 'none', anonColumns: 'id, event_id, receiver_id, cheer_type, created_at', owner: { column: 'giver_id', ownRowsOnly: false, noInsertAsOther: true }, why: 'cheers counts show on public profiles; guests can\'t see giver_id (#102)' },
  club_members: { anonSelect: 'all', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true }, why: 'club pages list members to guests' },
  club_poll_options: { anonSelect: 'none', anonInsert: 'none', why: 'club polls (#175): members read; written only by create_club_poll' },
  club_poll_votes: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true }, why: 'members see who picked what; written only by vote_club_poll' },
  club_polls: { anonSelect: 'none', anonInsert: 'none', why: 'members read; written only by create_club_poll / link_poll_event' },
  club_post_comments: { anonSelect: 'none', anonInsert: 'none' },
  club_post_likes: { anonSelect: 'none', anonInsert: 'none' },
  club_posts: { anonSelect: 'none', anonInsert: 'none' },
  clubs: { anonSelect: 'all', anonInsert: 'none', owner: { column: 'created_by', ownRowsOnly: false, noInsertAsOther: true }, why: 'guests browse clubs' },
  conversation_members: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true } },
  conversations: { anonSelect: 'none', anonInsert: 'none' },
  event_attendee_denials: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true }, why: 'denial reason: the attendee, host and co-hosts only; written by trigger (#102)' },
  event_attendees: { anonSelect: 'all', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true }, why: 'rosters are public on event pages' },
  event_bring_alert_log: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only: one "nobody is bringing it" alert per event (#256)' },
  event_bring_claims: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true }, why: 'who brings what is for signed-in users; writes only through claim_bring_item / release_bring_item (#256)' },
  event_bring_items: { anonSelect: 'all', anonInsert: 'none', why: 'the list shows on public event pages; hosts write through save_event_bring_items (#256)' },
  event_cohosts: { anonSelect: 'none', anonInsert: 'none' },
  event_comments: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true } },
  event_court_queues: { anonSelect: 'all', anonInsert: 'none', why: 'court queue for open play (#333): everyone who can see the event follows the courts; written only by save_court_queue() (host / co-host)' },
  event_guests: { anonSelect: 'all', anonInsert: 'none', why: '+1 guests count toward the public roster' },
  event_payment_holds: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true }, why: 'pay to join (#448): the player and the game\'s hosts read a hold; written only by the join trigger and the server jobs' },
  event_payment_links: { anonSelect: 'all', anonInsert: 'none', why: 'pay to join (#448): guests see a game\'s price and where to pay; written only by set_event_payment_link() (host / co-host)' },
  event_payments: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true } },
  event_reminder_log: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only (server jobs)' },
  event_reminder_sent: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only: which of a player\'s two reminders went out (#569, send_event_reminders)' },
  event_tags: { anonSelect: 'all', anonInsert: 'none', why: 'feed filters by tag for guests' },
  event_team_passes: { anonSelect: 'all', anonInsert: 'none', why: 'team passes (Dec 5 2026): guests see a game\'s team pass price; written only by set_event_team_pass() (host / co-host)' },
  events: { anonSelect: 'all', anonInsert: 'none', owner: { column: 'created_by', ownRowsOnly: false, noInsertAsOther: true }, why: 'guest browsing' },
  external_sessions: { anonSelect: 'all', anonInsert: 'none', why: 'venue sessions in the guest feed (Schelagg ingest writes)' },
  external_programs: { anonSelect: 'all', anonInsert: 'none', why: 'outside leagues and tournaments in the guest feed (Schelagg programs ingest writes)' },
  feedback_submissions: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true } },
  friend_requests: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'requester_id', ownRowsOnly: true, noInsertAsOther: true }, why: 'only the two people on a pending request see it; written only by the friend RPCs' },
  friendships: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true }, why: 'one row per direction, each person reads only their own; written only by the friend RPCs' },
  game_alert_log: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only: one new game alert per player and event (#170)' },
  major_cities: { anonSelect: 'all', anonInsert: 'none', why: 'reference list' },
  message_reactions: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true } },
  messages: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'sender_id', ownRowsOnly: false, noInsertAsOther: true } },
  notifications: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: false } },
  payment_credit_days: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only: each store\'s credits checked against its payments, a row a day (check_credits)' },
  payment_credits: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true }, why: 'refund credit (#454): a player reads their own ledger; written only by leave_paid_game(), join_with_credit() and resolve_refund_request()' },
  payment_order_items: { anonSelect: 'none', anonInsert: 'none', why: 'pay to join (#448): the store\'s host reads orders nobody matched; written only by record_payment_matches()' },
  payment_refund_requests: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true }, why: 'refund requests (#454): the asking player and the store\'s host read them; written only by leave_paid_game() and resolve_refund_request()' },
  payment_stores: { anonSelect: 'none', anonInsert: 'none', anonColumns: 'id, owner_id, club_id, provider, name, domain, defaults, last_synced_at, created_at', owner: { column: 'owner_id', ownRowsOnly: true, noInsertAsOther: true }, why: 'pay to join (#448): a host reads their own and their clubs\' stores (never the key); written only by save_payment_store() through the connect function' },
  point_balances: { anonSelect: 'all', anonInsert: 'none', why: 'points show on public profiles' },
  point_events: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true } },
  program_free_agents: { anonSelect: 'none', anonInsert: 'none', insertRejectedBy: 'trigger', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true }, why: 'Find a team (#304): signed-in players read unexpired rows (not silenced either way); guests get counts only via program_free_agent_counts(); the fill trigger refuses an unknown program (P0002)' },
  profiles: { anonSelect: 'all', anonInsert: 'none', why: 'public profile columns (PROFILE_BRIEF_SELECT)' },
  push_receipts: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only (server jobs)' },
  push_tokens: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true } },
  rate_limits: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'service-only counters behind check_rate_limit (#102)' },
  sponsored_events: { anonSelect: 'some', anonInsert: 'none', why: 'guests see sponsorships inside their window; admins write' },
  tags: { anonSelect: 'all', anonInsert: 'none', why: 'reference list' },
  tournament_comments: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: false, noInsertAsOther: true } },
  tournament_days: { anonSelect: 'none', anonInsert: 'none' },
  tournament_clubs: { anonSelect: 'none', anonInsert: 'none', why: 'clubs a tournament is linked to (#401): signed-in readers of the tournament and its host' },
  tournament_divisions: { anonSelect: 'none', anonInsert: 'none' },
  tournament_matches: { anonSelect: 'none', anonInsert: 'none' },
  tournament_pool_teams: { anonSelect: 'none', anonInsert: 'none' },
  tournament_pools: { anonSelect: 'none', anonInsert: 'none' },
  tournament_prizes: { anonSelect: 'some', anonInsert: 'none', why: 'prizes of public (non-draft, non-club-only) tournaments' },
  tournament_public_snapshots: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'saved copies behind get_public_tournament (embed widget); the function is the only reader' },
  tournament_rules: { anonSelect: 'some', anonInsert: 'none', why: 'rules of published tournaments' },
  tournament_sets: { anonSelect: 'none', anonInsert: 'none' },
  tournament_team_invitations: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'inviter_id', ownRowsOnly: false, noInsertAsOther: true } },
  tournament_team_join_requests: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'requester_id', ownRowsOnly: false, noInsertAsOther: true } },
  tournament_team_members: { anonSelect: 'none', anonInsert: 'none', insertRejectedBy: 'trigger' },
  tournament_teams: { anonSelect: 'none', anonInsert: 'none', insertRejectedBy: 'trigger' },
  tournament_trophies: { anonSelect: 'all', anonInsert: 'none', why: 'trophy cases on public profiles' },
  tournaments: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'created_by', ownRowsOnly: false, noInsertAsOther: true } },
  user_badges: { anonSelect: 'all', anonInsert: 'none', why: 'badges on public profiles' },
  user_event_templates: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true } },
  user_reports: { anonSelect: 'none', anonInsert: 'none', signedInSelect: 'none', why: 'reports are read and written only through report_user() / admin_* functions (#243); no client grants' },
  user_settings: { anonSelect: 'none', anonInsert: 'none', owner: { column: 'user_id', ownRowsOnly: true, noInsertAsOther: true } },
}
