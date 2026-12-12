import { supabase } from '../../lib/supabase'
import type { TablesInsert } from '../../types'

/**
 * Settings' Supabase calls (refactor 2/12, ideas/refactor-plan.md), modeled on
 * hooks/tournament/api.ts: explicit columns, typed results, a THROW on a Supabase `{ error }`.
 */

/** Saves a feedback form (Settings → Feedback) and returns the new row's id, for the email to the team. */
export async function insertFeedback(row: TablesInsert<'feedback_submissions'>): Promise<string> {
  const { data, error } = await supabase.from('feedback_submissions').insert(row).select('id').single()
  if (error) throw error
  return data.id
}
