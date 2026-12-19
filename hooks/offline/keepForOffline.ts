import { keepMyGames } from '../event/offline/keepMyGames'

/**
 * Everything kept for when there's no signal (#556), once Events has settled: the viewer's games,
 * then their tournaments and, when they have any, the Tournaments list (its copy is lib/querySnapshot's).
 * Each part comes from its own screen's chunk: a module two lazy chunks share joins the web's first load.
 */
export async function keepForOffline(userId: string, gameIds: string[]): Promise<void> {
  await keepMyGames(userId, gameIds).catch(() => { /* next time */ })
  const { keepMyTournaments } = await import('../../app/(app)/tournament/[id]')
  if (!(await keepMyTournaments(userId))) return
  const { keepTournamentList } = await import('../../app/(app)/tournaments')
  await keepTournamentList(userId)
}
