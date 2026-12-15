import type { WidgetSnapshot } from '../types'
import { withoutNulls } from '../utils/widgetData'

type HomeWidget = {
  updateSnapshot: (p: WidgetSnapshot) => void
  updateTimeline: (entries: { date: Date; props: WidgetSnapshot }[]) => void
}

/**
 * The home screen widget (WidgetKit, iPhone only): its handle for writing content.
 *
 * Dec 14 2026: build 23 crashed on every open because widgets/NextGame threw while it loaded
 * (a `null` in its starting content) and Events imports this. The widget is never worth the app:
 * it loads here inside a try, so if it throws the app runs without it, and all content has its
 * nulls removed before it reaches native code. `__tests__/homeWidgetSafety.test.ts` checks both.
 */
function load(): HomeWidget | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const widget = require('../widgets/NextGame').default as HomeWidget
    return {
      updateSnapshot: snapshot => widget.updateSnapshot(withoutNulls(snapshot)),
      updateTimeline: entries => widget.updateTimeline(entries.map(e => ({ date: e.date, props: withoutNulls(e.props) }))),
    }
  } catch {
    return null
  }
}

export const homeWidget: HomeWidget | null = load()
