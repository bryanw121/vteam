import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { widgetTimeline } from '../utils/widgetData'
import { homeWidget } from '../lib/homeWidget'
import type { EventWithDetails, MyUpcomingEvent } from '../types'

/**
 * Keeps the home screen widget in step with Events (Dec 12 2026): whenever the feed or the
 * viewer's games change (opening the app, pulling to refresh, joining or leaving), it writes the
 * widget's content, as a timeline (Dec 14 2026) so games drop off as they start and the day turns
 * at midnight without the app open. Signed out, the widget shows only games near you. Leaves out
 * what the viewer hid on Events. Writes only on a change.
 */
export function useWidgetSync(
  events: EventWithDetails[],
  myUpcoming: MyUpcomingEvent[],
  ready: boolean,
  hidden: ReadonlySet<string>,
): void {
  const last = useRef<string>('')
  useEffect(() => {
    if (!ready || Platform.OS !== 'ios') return
    const widget = homeWidget
    if (!widget) return
    const entries = widgetTimeline(events, myUpcoming, Date.now(), hidden)
    const json = JSON.stringify(entries.map(e => e.props))
    if (json === last.current) return
    try {
      widget.updateTimeline(entries)
      last.current = json
    } catch {
      /* the widget extension isn't in this build: nothing to update */
    }
  }, [events, myUpcoming, ready, hidden])
}
