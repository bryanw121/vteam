import type { PickerPlayer, ProfileBrief } from '../types'

/**
 * What the +1 / team spot picker lists (Dec 5 2026): friends first (narrowed by the search
 * text), then search results that aren't friends, never anyone already in the game or the viewer.
 */
export function pickerPlayers(
  friends: (ProfileBrief | null)[],
  found: PickerPlayer[],
  exclude: ReadonlyArray<string | null | undefined>,
  query: string,
): PickerPlayer[] {
  const skip = new Set(exclude.filter((id): id is string => !!id))
  const q = query.trim().toLowerCase()
  const matches = (p: Pick<PickerPlayer, 'username' | 'first_name' | 'last_name'>) =>
    !q || [p.username, p.first_name, p.last_name, [p.first_name, p.last_name].filter(Boolean).join(' ')]
      .some(v => (v ?? '').toLowerCase().includes(q))
  const out: PickerPlayer[] = []
  const seen = new Set<string>()
  for (const f of friends) {
    if (!f || skip.has(f.id) || seen.has(f.id) || !matches(f)) continue
    seen.add(f.id)
    out.push({ id: f.id, username: f.username, first_name: f.first_name, last_name: f.last_name, avatar_url: f.avatar_url, friend: true })
  }
  for (const p of found) {
    if (skip.has(p.id) || seen.has(p.id)) continue
    seen.add(p.id)
    out.push({ ...p, friend: false })
  }
  return out.slice(0, 12)
}
