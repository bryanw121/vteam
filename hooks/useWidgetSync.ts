import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { widgetSnapshot } from '../utils/widgetData'
import { homeWidget } from '../lib/homeWidget'
import type { EventWithDetails, MyUpcomingEvent } from '../types'

/**
 * Keeps the home screen widget in step with Events (Dec 12 2026): whenever the feed or the
 * viewer's games change (opening the app, pulling to refresh, joining or leaving), it writes the
 * widget's content. Signed out, the widget shows only games near you. Writes only on a change.
 */
export function useWidgetSync(events: EventWithDetails[], myUpcoming: MyUpcomingEvent[], ready: boolean): void {
  const last = useRef<string>('')
  useEffect(() => {
    if (!ready || Platform.OS !== 'ios') return
    const snapshot = widgetSnapshot(events, myUpcoming, Date.now())
    const json = JSON.stringify(snapshot)
    if (json === last.current) return
    const widget = homeWidget
    if (!widget) return
    try {
      widget.updateSnapshot(snapshot)
      last.current = json
    } catch {
      /* the widget extension isn't in this build: nothing to update */
    }
  }, [events, myUpcoming, ready])
}
