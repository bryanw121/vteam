import { useEffect, useMemo, useState } from 'react'
import { searchMembers } from '../lib/memberSearch'
import { pickerPlayers } from '../utils/playerPicker'
import { useFriends } from './useFriends'
import type { PickerPlayer, PlayerPickerModel } from '../types'

/**
 * The +1 / team spot picker's state (refactor 11/12 part 3e): what `PlayerPicker` used to read and
 * search itself. Friends first, then anyone a search finds after 2 characters and 250 ms (8
 * results, the game's players left out); a failed search lists nobody. The picker calls it once
 * where it mounts (the screen hands it in as `usePlayerPicker`), so my friends are still read only
 * when the +1 dialog or a team spot opens, never at page load.
 */
export function usePlayerPicker(exclude: ReadonlyArray<string | null | undefined>): PlayerPickerModel {
  const friends = useFriends()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<PickerPlayer[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) { setFound([]); return }
    let live = true
    setSearching(true)
    const timer = setTimeout(() => {
      searchMembers(q, { limit: 8, exclude })
        .then(rows => { if (live) setFound(rows) })
        .catch(() => { if (live) setFound([]) })
        .finally(() => { if (live) setSearching(false) })
    }, 250)
    return () => { live = false; clearTimeout(timer) }
  }, [query]) // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(
    () => pickerPlayers(friends.data.friends.map(f => f.profile), found, exclude, query),
    [friends.data.friends, found, exclude, query],
  )

  return { query, setQuery, searching, rows }
}
