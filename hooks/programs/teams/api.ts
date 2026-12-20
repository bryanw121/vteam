import { supabase } from '../../../lib/supabase'
import { draftColumns } from '../../../utils/freeAgents'
import type { FreeAgent, FreeAgentCount, FreeAgentDraft } from '../../../types'

/**
 * Find a team's Supabase calls (#304), modeled on hooks/tournament/api.ts: explicit columns, typed
 * results, and a THROW on a Supabase `{ error }`.
 */

/** Find a team rows with each player's public profile (#304). */
export const FREE_AGENT_SELECT =
  'id, program_id, user_id, want, positions, note, program_title, expires_on, created_at, updated_at, profiles (id, username, first_name, last_name, avatar_url, skill_level, position)'

/** How many players are looking, per program (numbers only, so guests get them too). */
export async function fetchFreeAgentCounts(programIds: string[]): Promise<FreeAgentCount[]> {
  const { data, error } = await supabase.rpc('program_free_agent_counts', { p_ids: programIds })
  if (error) throw error
  return (data ?? []) as FreeAgentCount[]
}

/** Who is looking for a team for one program (signed in; RLS hides expired and silenced rows). */
export async function fetchFreeAgents(programId: string): Promise<FreeAgent[]> {
  const { data, error } = await supabase
    .from('program_free_agents')
    .select(FREE_AGENT_SELECT)
    .eq('program_id', programId)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  return (data ?? []) as unknown as FreeAgent[]
}

/** Puts a player on a program's list, or changes their entry when `id` is given. */
export async function saveFreeAgent(programId: string, userId: string, draft: FreeAgentDraft, id: string | null): Promise<void> {
  const cols = draftColumns(draft)
  const { error } = id
    ? await supabase.from('program_free_agents').update(cols).eq('id', id)
    : await supabase.from('program_free_agents').insert({ ...cols, program_id: programId, user_id: userId })
  if (error) throw error
}

/** Takes an entry off the list. */
export async function removeFreeAgent(id: string): Promise<void> {
  const { error } = await supabase.from('program_free_agents').delete().eq('id', id)
  if (error) throw error
}
