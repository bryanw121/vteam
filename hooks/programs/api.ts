import { supabase } from '../../lib/supabase'
import { EXTERNAL_PROGRAM_MAX_AGE_MS, EXTERNAL_PROGRAM_SELECT, EXTERNAL_SESSION_SELECT } from '../../constants'
import { readAlsoOnRows } from '../../utils/alsoOnQuery'
import type { ExternalProgram, ExternalSession } from '../../types'

/**
 * Every Supabase call for volleyball outside vteam (Skelly's programs and sessions), modeled on
 * hooks/tournament/api.ts: explicit columns, typed results, and a THROW on a Supabase `{ error }`.
 * Guests can read both tables. Find a team is in ./teams/api, which Events doesn't load.
 */

/** Every fresh row of the programs mirror (one small table, all regions). */
export async function fetchExternalPrograms(): Promise<ExternalProgram[]> {
  const since = new Date(Date.now() - EXTERNAL_PROGRAM_MAX_AGE_MS).toISOString()
  const { data, error } = await supabase
    .from('external_programs')
    .select(EXTERNAL_PROGRAM_SELECT)
    .gte('checked_at', since)
    .order('starts_on', { ascending: true })
    .limit(500)
  if (error) throw error
  return (data ?? []) as unknown as ExternalProgram[]
}

/** One outside session by id, or null when it isn't there or was cancelled. */
export async function fetchOutsideSession(id: string): Promise<ExternalSession | null> {
  const { data: row, error } = await supabase.from('external_sessions').select(EXTERNAL_SESSION_SELECT).eq('id', id).not('canceled', 'is', true).maybeSingle()
  if (error) throw error
  const found = row as ExternalSession | null
  return found && found.id === id ? found : null
}

/** The source's later sessions, for the sheet's "Also on". */
export function fetchAlsoOn(session: Pick<ExternalSession, 'source_id' | 'starts_at'>): Promise<ExternalSession[]> {
  return readAlsoOnRows(supabase, session, Date.now())
}
