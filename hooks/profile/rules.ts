import { normalizeVolleyballPositions, normalizeVolleyballSkillLevel } from '../../utils'
import type { BadgeArt, BadgeArtMap, Profile, ProfileBrief } from '../../types'

/**
 * Profile rules (refactor 5/12): how rows become what the UI works with. Plain functions, no React or
 * Supabase (layers, docs/agents/layout.md).
 */

/** A `profiles` row as PostgREST returns it → the `Profile` the UI works with. */
export function normalizeProfileRow(row: Partial<Profile>): Profile {
  return {
    id: row.id as string,
    username: row.username as string,
    first_name: row.first_name ?? null,
    last_name: row.last_name ?? null,
    avatar_url: row.avatar_url ?? null,
    position: normalizeVolleyballPositions(row.position),
    skill_level: normalizeVolleyballSkillLevel(row.skill_level),
    created_at: row.created_at as string,
    selected_border: row.selected_border ?? null,
    selected_card_bg: row.selected_card_bg ?? null,
    bio: row.bio ?? null,
    notification_prefs: row.notification_prefs ?? null,
  }
}

export function toProfileBrief(p: ProfileBrief): ProfileBrief {
  return {
    id: p.id,
    username: p.username,
    first_name: p.first_name ?? null,
    last_name: p.last_name ?? null,
    avatar_url: p.avatar_url ?? null,
    selected_border: p.selected_border ?? null,
  }
}

/** Rows to a lookup by badge type, then tier. */
export function toBadgeArtMap(rows: BadgeArt[]): BadgeArtMap {
  const map: BadgeArtMap = {}
  for (const row of rows) {
    if (!row.image_url) continue
    ;(map[row.badge_type] ??= {})[row.tier] = row.image_url
  }
  return map
}
