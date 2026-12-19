import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation } from '../../lib/query'
import type { BalancePlayer, EventGuest, EventWithDetails, TeamAssignment, TeamMode } from '../../types'
import { saveTeamDraft } from './actions/api'
import { eventKeys, patchQuery } from './keys'
import { attendeeRowsWithProfiles, balanceAssignments, deriveAssignments, mergeAssignments, randomizeAssignments } from './derive'
import { loadTeamMode, saveTeamMode, teamModeNow } from '../../utils/teamMode'
import { reportEventError } from './telemetry'
import type { EventData } from '../../types'
import { toast } from '../../lib/toast'

/**
 * Team builder state for the People/Cheers tabs. `assignments` is the host's
 * working draft: it starts from the saved `team_number`/`team_pinned` columns
 * and is re-merged whenever the cached rows change (someone joins, a refetch
 * lands), keeping unsaved edits for players whose saved value didn't move.
 * Nothing is written until `saveTeams`.
 */
export function useEventTeams(data: EventData, isHostOrCohost: boolean) {
  const { id, userId, roster } = data
  const { attendingRows, attendingGuests, attendees } = roster

  const saved = useMemo(() => deriveAssignments(attendingRows, attendingGuests), [attendingRows, attendingGuests])
  const [assignments, setAssignments] = useState<Record<string, TeamAssignment>>(saved.assignments)
  const [numTeams, setNumTeams] = useState(2)
  const [mode, setModeState] = useState<TeamMode>(() => teamModeNow() ?? 'random')
  useEffect(() => {
    let alive = true
    void loadTeamMode().then(m => { if (alive) setModeState(m) })
    return () => { alive = false }
  }, [])
  const setMode = (m: TeamMode) => { setModeState(m); saveTeamMode(m) }
  const baseRef = useRef(saved.assignments)

  useEffect(() => {
    const base = baseRef.current
    baseRef.current = saved.assignments
    setAssignments(local => mergeAssignments(base, local, saved.assignments))
    if (Object.values(saved.assignments).some(a => a.team !== null)) {
      setNumTeams(prev => Math.max(prev, saved.maxTeam))
    }
  }, [saved])

  const playerIds = useMemo(
    () => [...attendees.map(p => p.id), ...attendingGuests.map(g => g.id)],
    [attendees, attendingGuests],
  )

  function togglePin(playerId: string) {
    setAssignments(prev => ({ ...prev, [playerId]: { ...prev[playerId], pinned: !prev[playerId]?.pinned } }))
  }

  function moveToTeam(playerId: string, team: number | null) {
    setAssignments(prev => ({ ...prev, [playerId]: { team, pinned: prev[playerId]?.pinned ?? false } }))
  }

  function resetTeams() {
    setAssignments(prev => {
      const next = { ...prev }
      Object.keys(next).forEach(k => { next[k] = { team: null, pinned: false } })
      return next
    })
  }

  /** Who balancing sees: attendees with their level and setter flag; guests have neither. */
  const balancePlayers = useMemo<BalancePlayer[]>(() => [
    ...attendees.map(p => ({ id: p.id, skillLevel: p.skill_level ?? null, isSetter: (p.position ?? []).includes('setter') })),
    ...attendingGuests.map(g => ({ id: g.id, skillLevel: null, isSetter: false })),
  ], [attendees, attendingGuests])

  /** The host's shuffle button: Randomize or Balance, by `mode`. */
  function randomizeTeams() {
    const result = mode === 'balanced'
      ? balanceAssignments(balancePlayers, assignments, numTeams)
      : randomizeAssignments(playerIds, assignments, numTeams)
    if (!result.ok) {
      toast.show({ title: result.title, message: result.message, variant: 'warning' })
      return
    }
    setAssignments(result.assignments)
  }

  const save = useMutation(
    async (draft: Record<string, TeamAssignment>) => {
      await saveTeamDraft(id, draft, new Set(attendingGuests.map(g => g.id)))
      return draft
    },
    {
      onSuccess: draft => {
        patchQuery<EventWithDetails | null>(eventKeys.root(id), ev => ev && {
          ...ev,
          event_attendees: attendeeRowsWithProfiles(ev).map(a => {
            const asgn = draft[a.user_id]
            return asgn ? { ...a, team_number: asgn.team, team_pinned: asgn.pinned } : a
          }),
        })
        patchQuery<EventGuest[]>(eventKeys.guests(id), rows => rows.map(g => {
          const asgn = draft[g.id]
          return asgn ? { ...g, team_number: asgn.team, team_pinned: asgn.pinned } : g
        }))
      },
      onError: e => {
        reportEventError(id, userId, 'saveTeams', e)
        toast.error("Couldn't save teams", e)
      },
    },
  )

  const totalPlayers = playerIds.length
  const hasTeams = isHostOrCohost ? totalPlayers > 0 : Object.values(assignments).some(a => a.team !== null)

  return {
    assignments,
    numTeams,
    setNumTeams,
    hasTeams,
    togglePin,
    moveToTeam,
    resetTeams,
    randomizeTeams,
    mode,
    setMode,
    balancePlayers,
    saveTeams: () => { void save.mutate(assignments) },
    savingTeams: save.isPending,
  }
}

