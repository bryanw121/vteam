import { useEffect } from 'react'
import { useFeedCity } from './useFeedCity'
import { regionTimeZone } from '../utils/cityTime'
import { syncWidget } from '../lib/widgetSync'
import type { EventWithDetails } from '../types'

/**
 * Keeps the home and lock screen widget in step with the games the Events feed has loaded: the
 * viewer's next game and what's on in their city today, in that city's clock. iPhone only; a
 * no-op elsewhere (`lib/widgetSync.ts`).
 */
export function useWidgetSync(events: EventWithDetails[], userId: string | null) {
  const city = useFeedCity()
  useEffect(() => {
    syncWidget({ events, userId, cityName: city.name, timeZone: regionTimeZone(city.region) })
  }, [events, userId, city.name, city.region])
}
