import { Platform } from 'react-native'
import { File, Paths } from 'expo-file-system'
import type { DeviceStore } from '../types'

/**
 * Small synchronous storage for device copies on the phone apps (#625): one file per key under
 * the app's documents (`vteam-snap-<key>.json`), read with `File.textSync` like the colour
 * scheme (lib/appearanceStore.ts), so the feed and the small per-viewer reads are seeded before
 * the first render. Before this the iPhone app waited for the server on every launch
 * (feed_first_paint all `fetch`, p50 501 ms) and showed nothing during an outage.
 *
 * Writes are coalesced per key (at most one every `WRITE_EVERY_MS`); a remove cancels a pending
 * write, so sign-out never lets an old copy land after it. Files over `MAX_FILE_BYTES` aren't kept.
 */
export const WRITE_EVERY_MS = 5_000
export const MAX_FILE_BYTES = 300_000

const pending = new Map<string, { value: string; timer: ReturnType<typeof setTimeout> }>()
const lastWrite = new Map<string, number>()

function fileFor(key: string): File | null {
  try { return new File(Paths.document, `vteam-snap-${key.replace(/[^a-z0-9._-]/gi, '_')}.json`) } catch { return null }
}

function writeNow(key: string, value: string): void {
  lastWrite.set(key, Date.now())
  try {
    const f = fileFor(key)
    if (!f) return
    if (value.length > MAX_FILE_BYTES) { if (f.exists) f.delete(); return }
    if (!f.exists) f.create()
    f.writeSync(value)
  } catch { /* a full disk or a missing module: the copy is only a speed-up */ }
}

function fileStore(): DeviceStore {
  return {
    getItem: key => {
      const queued = pending.get(key)
      if (queued) return queued.value
      try {
        const f = fileFor(key)
        return f && f.exists ? f.textSync() : null
      } catch {
        return null
      }
    },
    setItem: (key, value) => {
      const queued = pending.get(key)
      if (queued) { queued.value = value; return }
      const wait = (lastWrite.get(key) ?? 0) + WRITE_EVERY_MS - Date.now()
      if (wait <= 0) { writeNow(key, value); return }
      const entry = { value, timer: setTimeout(() => { pending.delete(key); writeNow(key, entry.value) }, wait) }
      pending.set(key, entry)
    },
    removeItem: key => {
      const queued = pending.get(key)
      if (queued) { clearTimeout(queued.timer); pending.delete(key) }
      try {
        const f = fileFor(key)
        if (f && f.exists) f.delete()
      } catch { /* ignore */ }
    },
  }
}

let files: DeviceStore | null = null

export function deviceStore(): DeviceStore | null {
  // Jest renders some tests as web on the native file: give them localStorage like the browser.
  if (Platform.OS === 'web') {
    try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null } catch { return null }
  }
  return (files ??= fileStore())
}

/** Test-only. */
export function __resetDeviceStore(): void {
  pending.forEach(p => clearTimeout(p.timer))
  pending.clear()
  lastWrite.clear()
  files = null
}
