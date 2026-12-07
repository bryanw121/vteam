import { supabase } from './supabase'
import { isDisabled, loadAnonId } from './analytics'

// Its own module, imported only by the search screen (a lazy route), so it stays out of the
// first-load scripts (#581: in lib/analytics it put them 1 KB over budget).

/** How long the search box must stay still before its words count as a search term (#574). */
export const SEARCH_TERM_SETTLE_MS = 1500

/**
 * A search someone stopped on (#574): the words, kept apart from usage events and without a name
 * (note_search_term: no user or session, only this device's random id so devices can be counted;
 * emails, phone numbers and links are dropped on the server). Off whenever analytics is. Never throws.
 */
export function noteSearchTerm(term: string, opts: { scope: string; region: string | null; results: number }): void {
  try {
    if (isDisabled() || term.trim().length < 2) return
    void loadAnonId().then(device =>
      supabase.rpc('note_search_term', { p_term: term, p_scope: opts.scope, p_region: opts.region ?? '', p_results: opts.results, p_device: device }),
    ).catch(() => {})
  } catch { /* never break the app for metrics */ }
}
