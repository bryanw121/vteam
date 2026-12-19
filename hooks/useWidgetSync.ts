import type { EventWithDetails, MyUpcomingEvent } from '../types'

/**
 * No home screen widget off iPhone (Android and the web): the .ios file has the real one, so the
 * widget's code stays out of their bundles (the web's first load paid 1 KB for it, #721).
 */
export function useWidgetSync(
  _events: EventWithDetails[],
  _myUpcoming: MyUpcomingEvent[],
  _ready: boolean,
  _hidden: ReadonlySet<string>,
): void {}
