/**
 * Refactor 3/12 (ideas/refactor-plan.md): the venue picker's `places-proxy` calls move out of
 * `components/LocationPickerField.tsx` into an api module. These pin today's behaviour: the body
 * each call sends, the cache that saves a second autocomplete call (in memory, then storage for
 * 24 h), and that a failed call throws, so the move is provably the same requests.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'

const mockInvoke = jest.fn()
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } } }))

import { autocomplete, getPlaceCoords, newSessionToken } from '../components/LocationPickerField'

const PREDICTION = { place_id: 'p1', description: 'Zilker Park, Austin, TX', structured_formatting: { main_text: 'Zilker Park', secondary_text: 'Austin, TX' } }

beforeEach(async () => {
  mockInvoke.mockReset()
  await AsyncStorage.clear()
})

describe('places autocomplete', () => {
  it('asks the proxy with the query and the session token, and returns its predictions', async () => {
    mockInvoke.mockResolvedValue({ data: { predictions: [PREDICTION] }, error: null })
    await expect(autocomplete('Zilker One', 'tok-1')).resolves.toEqual([PREDICTION])
    expect(mockInvoke).toHaveBeenCalledTimes(1)
    expect(mockInvoke).toHaveBeenCalledWith('places-proxy', { body: { action: 'autocomplete', input: 'Zilker One', sessiontoken: 'tok-1' } })
  })

  it('answers the same query again from memory, whatever its case and spaces, without a call', async () => {
    mockInvoke.mockResolvedValue({ data: { predictions: [PREDICTION] }, error: null })
    await autocomplete('Zilker Two', 'tok-1')
    await expect(autocomplete('  zilker two ', 'tok-2')).resolves.toEqual([PREDICTION])
    expect(mockInvoke).toHaveBeenCalledTimes(1)
  })

  it('saves answers for 24 hours under a versioned storage key', async () => {
    mockInvoke.mockResolvedValue({ data: { predictions: [PREDICTION] }, error: null })
    await autocomplete('Gregory Gym', 'tok-1')
    const raw = await AsyncStorage.getItem('gmaps:v3:gregory gym')
    expect(JSON.parse(raw as string)).toEqual({ data: [PREDICTION], ts: expect.any(Number) })
  })

  it('reads a fresh stored answer without a call, and ignores one older than 24 hours', async () => {
    await AsyncStorage.setItem('gmaps:v3:fresh park', JSON.stringify({ data: [PREDICTION], ts: Date.now() - 60_000 }))
    await expect(autocomplete('Fresh Park', 't')).resolves.toEqual([PREDICTION])
    expect(mockInvoke).not.toHaveBeenCalled()

    await AsyncStorage.setItem('gmaps:v3:stale park', JSON.stringify({ data: [PREDICTION], ts: Date.now() - 25 * 60 * 60 * 1000 }))
    mockInvoke.mockResolvedValue({ data: { predictions: [] }, error: null })
    await expect(autocomplete('Stale Park', 't')).resolves.toEqual([])
    expect(mockInvoke).toHaveBeenCalledTimes(1)
  })

  it('treats a reply without predictions as none', async () => {
    mockInvoke.mockResolvedValue({ data: {}, error: null })
    await expect(autocomplete('Nowhere Lane', 't')).resolves.toEqual([])
  })

  it('throws the proxy error and caches nothing', async () => {
    const boom = new Error('proxy down')
    mockInvoke.mockResolvedValue({ data: null, error: boom })
    await expect(autocomplete('Broken Court', 't')).rejects.toBe(boom)
    expect(await AsyncStorage.getItem('gmaps:v3:broken court')).toBeNull()
  })
})

describe('place coordinates', () => {
  it('asks for the place with the same session token and returns its location', async () => {
    mockInvoke.mockResolvedValue({ data: { result: { geometry: { location: { lat: 30.27, lng: -97.77 } } } }, error: null })
    await expect(getPlaceCoords('p1', 'tok-1')).resolves.toEqual({ lat: 30.27, lng: -97.77 })
    expect(mockInvoke).toHaveBeenCalledWith('places-proxy', { body: { action: 'details', place_id: 'p1', sessiontoken: 'tok-1' } })
  })

  it('returns null when the reply has no location', async () => {
    mockInvoke.mockResolvedValue({ data: { result: {} }, error: null })
    await expect(getPlaceCoords('p1', 't')).resolves.toBeNull()
  })

  it('throws the proxy error', async () => {
    const boom = new Error('nope')
    mockInvoke.mockResolvedValue({ data: null, error: boom })
    await expect(getPlaceCoords('p1', 't')).rejects.toBe(boom)
  })
})

describe('session token', () => {
  it('is a fresh string each time', () => {
    const a = newSessionToken()
    const b = newSessionToken()
    expect(typeof a).toBe('string')
    expect(a.length).toBeGreaterThan(8)
    expect(a).not.toBe(b)
  })
})
