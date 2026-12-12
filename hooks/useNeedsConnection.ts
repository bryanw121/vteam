import { useServerHealth } from '../lib/serverHealth'

/**
 * True while the device has no connection (#556): Join, Leave, sending a message and giving cheers
 * are disabled and say "needs a connection" instead of being queued (a queued join could land in a
 * full or paid game later). Every write control asks this one hook, so they all disable the same way
 * (`__tests__/needsConnection.test.tsx`). A server outage is not this: the server just isn't answering.
 */
export function useNeedsConnection(): boolean {
  const health = useServerHealth()
  return health.status === 'down' && health.cause === 'network'
}
