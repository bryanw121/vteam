import type { DeviceStore } from '../types'

/**
 * Small synchronous storage for device copies (#625): the browser's localStorage on web.
 * Native keeps one file per key (`deviceStore.ts`), so the phone apps can seed the cache before
 * the first render too. Every call is safe in private mode or with no window.
 */
function local(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export function deviceStore(): DeviceStore | null {
  const s = local()
  if (!s) return null
  return {
    getItem: key => { try { return s.getItem(key) } catch { return null } },
    setItem: (key, value) => { try { s.setItem(key, value) } catch { /* quota: only a speed-up */ } },
    removeItem: key => { try { s.removeItem(key) } catch { /* ignore */ } },
  }
}
