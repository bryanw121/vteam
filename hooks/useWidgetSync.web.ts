import type { EventWithDetails } from '../types'

/** Web has no widget: nothing to keep in step, and nothing added to the first-load scripts. */
export function useWidgetSync(_events: EventWithDetails[], _userId: string | null): void {}
