import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../../lib/supabase'
import type { GooglePlacePrediction } from '../../types'

/**
 * The venue picker's `places-proxy` calls (refactor 3/12, ideas/refactor-plan.md), moved out of
 * components/LocationPickerField.tsx unchanged: autocomplete answers are cached in memory and in
 * storage for 24 h, and a proxy error THROWS.
 */

type GooglePrediction = GooglePlacePrediction

const CACHE_V     = 'v3'
const CACHE_TTL   = 24 * 60 * 60 * 1000 // 24 hours

// Module-level session cache — survives re-mounts, cleared on app restart
const sessionCache = new Map<string, GooglePrediction[]>()

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getCached(key: string): Promise<GooglePrediction[] | null> {
  if (sessionCache.has(key)) return sessionCache.get(key)!
  try {
    const raw = await AsyncStorage.getItem(`gmaps:${CACHE_V}:${key}`)
    if (!raw) return null
    const { data, ts } = JSON.parse(raw) as { data: GooglePrediction[]; ts: number }
    if (Date.now() - ts > CACHE_TTL) return null
    sessionCache.set(key, data)
    return data
  } catch {
    return null
  }
}

async function setCache(key: string, data: GooglePrediction[]) {
  sessionCache.set(key, data)
  try {
    await AsyncStorage.setItem(`gmaps:${CACHE_V}:${key}`, JSON.stringify({ data, ts: Date.now() }))
  } catch {}
}

export function newSessionToken() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

async function callProxy(body: Record<string, string>): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke('places-proxy', { body })
  if (error) throw error
  return data
}

export async function autocomplete(q: string, sessionToken: string): Promise<GooglePrediction[]> {
  const cacheKey = q.toLowerCase().trim()
  const cached = await getCached(cacheKey)
  if (cached) return cached // cached — no API call, session token not consumed

  const json = await callProxy({ action: 'autocomplete', input: q, sessiontoken: sessionToken }) as { predictions?: GooglePrediction[] }
  const data = json.predictions ?? []
  await setCache(cacheKey, data)
  return data
}

export async function getPlaceCoords(placeId: string, sessionToken: string): Promise<{ lat: number; lng: number } | null> {
  // Passing the same sessionToken closes the session — autocomplete + details billed as one
  const json = await callProxy({ action: 'details', place_id: placeId, sessiontoken: sessionToken }) as { result?: { geometry?: { location?: { lat: number; lng: number } } } }
  return json.result?.geometry?.location ?? null
}
