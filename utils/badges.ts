import { BADGE_DEFINITIONS, BETA_ACTIVE, VEX_MEMBER_ACTIVE, badgeTierLabel } from '../constants/badges'
import type { BadgeDef } from '../constants/badges'
import type { BadgeAwardPlan, BadgeStats, UserBadge } from '../types'

// Badges are awarded on the server (award_my_badges / award_badges_for, #489). The pure planner
// below is the same rule the server applies; __tests__/badgeServerSync.test.ts keeps the
// thresholds in the migration in step with constants/badges.ts.

/**
 * The badge list after an award: changed rows replace theirs (upgrades), new
 * ones go last (they have no display slot, and the list is ordered by slot).
 * Lets the check update the cache from the rows the award returned instead of
 * reading the whole list again (#224).
 */
export function mergeAwardedBadges(existing: UserBadge[], awarded: UserBadge[]): UserBadge[] {
  const byId = new Map(awarded.map(b => [b.id, b]))
  const merged = existing.map(b => byId.get(b.id) ?? b)
  const known = new Set(existing.map(b => b.id))
  return [...merged, ...awarded.filter(b => !known.has(b.id))]
}

// ─── Award logic ──────────────────────────────────────────────────────────────

/** Numeric value of the stat a badge is judged on. Booleans count as 1/0. */
export function badgeStatValue(def: BadgeDef, stats: BadgeStats): number {
  switch (def.stat) {
    case 'beta_active':       return BETA_ACTIVE ? 1 : 0
    case 'vex_member':        return VEX_MEMBER_ACTIVE ? 1 : 0
    case 'tournament_hosted': return stats.tournament_hosted ? 1 : 0
    case 'profile_complete':  return stats.profile_complete ? 1 : 0
    default:                  return stats[def.stat as keyof BadgeStats] as number
  }
}

/**
 * Pure planning step: what should be awarded or upgraded, given stats and the
 * badges a user already holds. Separated from the writes so the threshold logic
 * is unit-testable without a database.
 *
 * A badge is never downgraded or revoked — manually granted badges (the Vex is
 * awarded by hand; see `VEX_MEMBER_ACTIVE`) must survive every check.
 */
export function planBadgeAwards(stats: BadgeStats, existingBadges: UserBadge[]): BadgeAwardPlan {
  const plan: BadgeAwardPlan = { inserts: [], upgrades: [] }

  for (const def of BADGE_DEFINITIONS) {
    const statValue = badgeStatValue(def, stats)

    // Highest tier the user qualifies for
    const qualifyingTiers = def.tiers.filter(t => statValue >= t.threshold)
    if (qualifyingTiers.length === 0) continue
    const highest = qualifyingTiers[qualifyingTiers.length - 1]

    const existing = existingBadges.find(b => b.badge_type === def.type)

    if (!existing) {
      plan.inserts.push({
        badge_type: def.type, tier: highest.tier,
        label: highest.label, description: def.description,
      })
    } else if (highest.tier > existing.tier) {
      plan.upgrades.push({
        id: existing.id, badge_type: def.type, tier: highest.tier,
        label: badgeTierLabel(def, highest.tier), description: def.description,
      })
    }
  }

  return plan
}

