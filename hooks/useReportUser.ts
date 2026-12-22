import { useCallback } from 'react'
import { useMutation } from '../lib/query'
import { track } from '../lib/analytics'
import { toast } from '../lib/toast'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { sendUserReport } from './profile/api'
import type { ReportSendAfter, ReportSheetSending, ReportUserInput } from '../types'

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

/**
 * What a screen hands `ReportSheet` (refactor 11/12): send the report, then block when the sheet
 * asks, then tell the sheet it was sent. Any failure, the report's or the block's, toasts with
 * Try again, which sends the same report again.
 */
export function useReportSheet(): ReportSheetSending {
  const { send, isPending } = useReportUser()
  const sendReport = useCallback(async function sendOnce(input: ReportUserInput, after: ReportSendAfter): Promise<void> {
    try {
      const id = await send(input)
      if (id === undefined) throw new Error('report failed')
      if (after.silence) await after.silence()
      after.onSent()
    } catch (e) {
      toast.error("Couldn't send the report", e, { label: 'Try again', onPress: () => void sendOnce(input, after) })
    }
  }, [send])
  return { sendReport, sending: isPending }
}
