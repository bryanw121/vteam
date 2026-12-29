import { useRequireSignIn } from '../useRequireSignIn'
import { useNeedsConnection } from '../useNeedsConnection'
import { useClubMembership } from './useClubMembership'
import type { ClubListItem, ClubRowModel } from '../../types'

/**
 * One row's Join on the Clubs tab (refactor 11/12 part 3g): what `ClubRow` used to read and do
 * itself. Whether Join waits for a connection, whether this row's join is saving, and the tap: a
 * guest is asked to sign in, anyone else joins. One mutation per row, so joining two clubs in a
 * row never drops the second tap (#305); the screen hands it in and each row calls it once.
 */
export function useClubRow(club: ClubListItem, userId: string | null, listKey: string): ClubRowModel {
  const requireSignIn = useRequireSignIn()
  const offline = useNeedsConnection()
  const join = useClubMembership(club.id, { listKey, listClub: club })

  function onJoin() {
    if (!userId) { requireSignIn(); return }
    void join.mutate('join')
  }

  return { offline, joining: join.isPending, onJoin }
}
