import type { MappedReclubProfile, ReclubProfileInput } from '../types/reclub'

const HANDLE_RE = /^[a-zA-Z0-9._-]{2,40}$/
const BIO_MAX_LEN = 300
const NAME_MAX_LEN = 60

/**
 * Extracts a clean Reclub handle from `@alice`, `alice`, or a Reclub profile URL
 * (`https://reclub.co/@alice`, `https://reclub.co/users/alice`). Returns null if invalid.
 */
export function normalizeReclubHandle(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  let candidate = trimmed
  const urlMatch = /^https?:\/\/(?:www\.)?reclub\.co\/(?:users\/|@)?([^/?#\s]+)/i.exec(trimmed)
  if (urlMatch) {
    candidate = urlMatch[1]
  } else if (candidate.startsWith('@')) {
    candidate = candidate.slice(1)
  }
  return HANDLE_RE.test(candidate) ? candidate : null
}

/**
 * Generates a short, human-copyable verification code to paste into a Reclub bio
 * to prove ownership of the handle before importing (#16).
 */
export function generateReclubClaimCode(seed: string): string {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0').slice(0, 6)
  return `vteam-claim-${hex}`
}

/** Case-insensitive check that the Reclub bio contains the player's claim code. */
export function verifyClaimCodeInBio(bio: string | null | undefined, code: string): boolean {
  if (!bio || !code) return false
  return bio.toLowerCase().includes(code.trim().toLowerCase())
}

function cleanHttpsUrl(url: string | null | undefined): string | null {
  const s = url?.trim()
  if (!s) return null
  try {
    const parsed = new URL(s)
    return parsed.protocol === 'https:' ? parsed.toString() : null
  } catch {
    return null
  }
}

function splitName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  displayName: string | null | undefined,
): { first_name: string | null; last_name: string | null } {
  const f = firstName?.trim() || ''
  const l = lastName?.trim() || ''
  if (f || l) {
    return {
      first_name: f ? f.slice(0, NAME_MAX_LEN) : null,
      last_name: l ? l.slice(0, NAME_MAX_LEN) : null,
    }
  }
  const d = displayName?.trim() || ''
  if (!d) return { first_name: null, last_name: null }
  const idx = d.indexOf(' ')
  if (idx === -1) return { first_name: d.slice(0, NAME_MAX_LEN), last_name: null }
  return {
    first_name: d.slice(0, idx).trim().slice(0, NAME_MAX_LEN) || null,
    last_name: d.slice(idx + 1).trim().slice(0, NAME_MAX_LEN) || null,
  }
}

/**
 * Parses a JSON object exported or copied from Reclub. Any reputation fields
 * (points, kudos, ratings, match history) are ignored by design.
 */
export function parseReclubProfileJson(raw: string): ReclubProfileInput | null {
  let obj: unknown
  try {
    obj = JSON.parse(raw)
  } catch {
    return null
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null
  const r = obj as Record<string, unknown>
  const handle = typeof r.handle === 'string' ? normalizeReclubHandle(r.handle) : null
  if (!handle) return null
  const clubs = Array.isArray(r.clubs)
    ? r.clubs.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).map(c => c.trim())
    : []
  return {
    handle,
    displayName: typeof r.displayName === 'string' ? r.displayName : typeof r.name === 'string' ? r.name : null,
    firstName: typeof r.firstName === 'string' ? r.firstName : null,
    lastName: typeof r.lastName === 'string' ? r.lastName : null,
    bio: typeof r.bio === 'string' ? r.bio : null,
    avatarUrl: typeof r.avatarUrl === 'string' ? r.avatarUrl : typeof r.avatar_url === 'string' ? r.avatar_url : null,
    clubs,
  }
}

/**
 * Maps a verified Reclub profile into safe VTeam profile fields (#16).
 * Strips any verification claim code from the bio and never imports reputation.
 */
export function mapReclubToProfile(input: ReclubProfileInput, claimCode?: string): MappedReclubProfile {
  const handle = normalizeReclubHandle(input.handle) ?? input.handle.trim()
  const { first_name, last_name } = splitName(input.firstName, input.lastName, input.displayName)
  let bio = input.bio?.trim() || null
  if (bio && claimCode) {
    bio = bio.replace(new RegExp(claimCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '').replace(/\s{2,}/g, ' ').trim() || null
  }
  if (bio) bio = bio.slice(0, BIO_MAX_LEN)
  const clubs = [...new Set((input.clubs ?? []).map(c => c.trim()).filter(Boolean))].slice(0, 20)
  return {
    source: 'reclub',
    handle,
    first_name,
    last_name,
    bio,
    avatar_url: cleanHttpsUrl(input.avatarUrl),
    clubs,
  }
}
