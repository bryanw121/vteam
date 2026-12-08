import { nextGameWidget } from '../widgets/NextGameWidget'
import { timelineKey, widgetTimeline, type WidgetInput } from '../utils/widgetSnapshot'
import { Sentry } from './sentry'

let lastKey: string | null = null

/**
 * Plans the widget's next days from the games the app has loaded and hands them to WidgetKit,
 * only when that changes what it would draw (the feed re-renders often).
 */
export function syncWidget(input: WidgetInput): void {
  try {
    const entries = widgetTimeline(input, Date.now())
    const key = timelineKey(entries)
    if (key === lastKey) return
    nextGameWidget.updateTimeline(entries)
    lastKey = key
  } catch (e) {
    // The widget keeps its last timeline; say why rather than fail quietly.
    Sentry.captureException(e, { tags: { area: 'widget' } })
  }
}
