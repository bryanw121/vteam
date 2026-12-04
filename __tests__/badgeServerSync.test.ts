import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { BADGE_DEFINITIONS } from '../constants/badges'

// Badges are awarded on the server since Dec 4 2026 (#489). Its thresholds and labels live in
// public.badge_tiers(); the app shows them from constants/badges.ts. The newest migration that
// defines badge_tiers() must list exactly the app's tiers (vex_spirit aside: granted by hand).
const MIGRATIONS = join(__dirname, '../supabase/migrations')

function serverTiers(): string[] {
  const file = readdirSync(MIGRATIONS).filter(f => !f.endsWith('.down.sql')).sort().reverse()
    .find(f => readFileSync(join(MIGRATIONS, f), 'utf8').includes('function public.badge_tiers()'))
  if (!file) throw new Error('no migration defines public.badge_tiers()')
  const sql = readFileSync(join(MIGRATIONS, file), 'utf8')
  const body = sql.slice(sql.indexOf('function public.badge_tiers()'), sql.indexOf('$$;', sql.indexOf('function public.badge_tiers()')))
  return [...body.matchAll(/\('(\w+)', '(\w+)', (\d+), (\d+), '((?:[^']|'')*)', '((?:[^']|'')*)'\)/g)]
    .map(m => [m[1], m[2], m[3], m[4], m[5].replace(/''/g, "'"), m[6].replace(/''/g, "'")].join(' | '))
}

it('the server awards the same badges, tiers, thresholds and labels the app shows', () => {
  const app = BADGE_DEFINITIONS.filter(d => d.type !== 'vex_spirit')
    .flatMap(d => d.tiers.map(t => [d.type, d.stat, t.tier, t.threshold, t.label, d.description].join(' | ')))
  expect(serverTiers()).toEqual(app)
})
