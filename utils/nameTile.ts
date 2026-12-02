import { CLUB_TILE_COLORS } from '../constants/theme'

/** "SS" for Sand Sharks ATX, "E" for Eastside: up to two initials. */
export function clubInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(w => /^[A-Za-z0-9]/.test(w))
  return words.slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?'
}

/** The same fill for a club (or a person without a photo) everywhere, from its name. */
export function nameColor(name: string): string {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffffff
  return CLUB_TILE_COLORS[Math.abs(h) % CLUB_TILE_COLORS.length]
}
