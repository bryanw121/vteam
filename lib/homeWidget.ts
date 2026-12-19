import type { WidgetSnapshot } from '../types'

/** No home screen widget off iPhone (Android and the web): the .ios file has the real one, so it stays out of their bundles. */
export const homeWidget: {
  updateSnapshot: (p: WidgetSnapshot) => void
  updateTimeline: (entries: { date: Date; props: WidgetSnapshot }[]) => void
} | null = null
