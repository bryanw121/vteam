import { useCallback } from 'react'
import { useMutation } from '../lib/query'
import { track } from '../lib/analytics'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { sendUserReport } from './profile/api'
import type { ReportUserInput } from '../types'

/**
 * Report a player (#243) through `report_user()`: signed-in only, never yourself, 10 a day,
 * one open report per person and context. Throws on failure so the sheet can show it.
 */
export async function reportUser(input: ReportUserInput): Promise<string> {
  const id = await sendUserReport(input)
  track(ANALYTICS_EVENTS.reportSent, { kind: input.kind, reason: input.reason })
  return id
}

export function useReportUser() {
  const { mutate, isPending, error } = useMutation(reportUser)
  const send = useCallback((input: ReportUserInput) => mutate(input), [mutate])
  return { send, isPending, error }
}
