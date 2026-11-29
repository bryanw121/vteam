/** Input parsed from a Reclub profile page or manual export (#16). */
export type ReclubProfileInput = {
  handle: string
  displayName?: string | null
  firstName?: string | null
  lastName?: string | null
  bio?: string | null
  avatarUrl?: string | null
  clubs?: string[]
}

/**
 * Mapped fields safe to apply to a VTeam `profiles` row (#16).
 * Reputation (points, cheers/kudos, badges) is never imported.
 */
export type MappedReclubProfile = {
  source: 'reclub'
  handle: string
  first_name: string | null
  last_name: string | null
  bio: string | null
  avatar_url: string | null
  clubs: string[]
}
