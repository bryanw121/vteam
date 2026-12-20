import { useMemo } from 'react'
import { STALE } from '../constants/cache'
import { queryKey, useFocusRefetch, useQuery } from '../lib/query'
import { useToday } from './useToday'
import { useFeedRegion } from './useFeedCity'
import { fetchExternalPrograms } from './programs/api'
import { programsForRegion } from '../utils/externalPrograms'
import type { ExternalProgram, ProgramsForRegion } from '../types'

export const externalProgramsKey = queryKey('external-programs')

/**
 * Leagues and tournaments run outside vteam, from Schelagg's programs feed (`external_programs`,
 * ingested every two hours; guests can read it). One small table for every region, read once and
 * grouped for the viewer's region. Rows Schelagg hasn't checked within EXTERNAL_PROGRAM_MAX_AGE_MS
 * are left out: a stopped ingest shows nothing rather than an old deadline or price.
 */
export function useExternalPrograms(): { data: ProgramsForRegion | null; isLoading: boolean; error: unknown; refetch: (o?: { force?: boolean }) => Promise<unknown> } {
  const region = useFeedRegion()
  const today = useToday()
  const q = useQuery(externalProgramsKey, fetchExternalPrograms, { staleMs: STALE.programs })
  useFocusRefetch(externalProgramsKey)
  const data = useMemo(() => (q.data ? programsForRegion(q.data, region, today) : null), [q.data, region, today])
  return { data, isLoading: q.isLoading, error: q.error, refetch: q.refetch }
}

/** One outside program by id, from the same cached read as the lists (Find a team, #304). */
export function useExternalProgram(id: string): { program: ExternalProgram | null; isLoading: boolean; error: unknown; refetch: (o?: { force?: boolean }) => Promise<unknown> } {
  const q = useQuery(externalProgramsKey, fetchExternalPrograms, { staleMs: STALE.programs })
  const program = useMemo(() => q.data?.find(p => p.id === id) ?? null, [q.data, id])
  return { program, isLoading: q.isLoading, error: q.error, refetch: q.refetch }
}
