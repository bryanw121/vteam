import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { cityClock, cityDate, cityDateKey, cityParts, cityTime, cityTimeZone, cityToday, deviceTimeIfDifferent, fromCityWall, nextDateKey, regionTimeZone, setCityTimeZone, toCityWall } from '../utils/cityTime'
import { emptyForm, eventDates, formStart } from '../utils/hostForm'
import { FEED_REGIONS } from '../constants/feedRegions'
import { cityWall } from './helpers/clock'

// Game times in the game's city, never the phone's (#527; tenet in CLAUDE.md). On Dec 5 2026 a
// 7:00 PM Austin game read 5:00 PM on a phone set to Los Angeles and "Tomorrow · 1:00 AM" in a
// London browser, while its share text and reminder said 7:00 PM. Every browser check ran at
// America/Chicago, so nothing saw it.
//
// This fails when a file not listed below formats a time or reads clock fields on the device's
// zone: `getHours()`, `getMinutes()`, `getDay()`, `toDateString()`, or `formatTime/formatDate/
// formatDateTime(` without `timeZone` on the same line. Use utils/cityTime (cityTime, cityDate,
// cityParts, cityDateKey, cityToday) instead. Calendar math on built dates (`new Date(y, m, d)`,
// getDate/getMonth) is zone-free and not counted.
const ROOT = resolve(__dirname, '..')

/**
 * Every file is held to it (#527 part 3 emptied the old not-yet list). A line that reads clock
 * fields on purpose says why in a note on that line, which a reviewer sees:
 *  - `// wall clock: …` for dates built from a day or a picker's wall value (`new Date(y, m, d)`,
 *    a calendar cell, the host form), where the device zone only does arithmetic;
 *  - `// device clock: …` for times the phone itself owns (a scoresheet kept at the court, which
 *    months to fetch, a fallback with no Intl).
 */
const NOTE = /\/\/ (wall|device) clock\b/
const CLOCK_READ = /\.(getHours|getMinutes|getDay|toDateString)\(\)/
const FORMAT_CALL = /\bformat(Time|Date|DateTime)\(/g

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

/** The text of a call from its opening parenthesis to the matching close. */
function callText(src: string, open: number): string {
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') depth++
    else if (src[i] === ')' && --depth === 0) return src.slice(open, i + 1)
  }
  return src.slice(open)
}

export function usesDeviceZone(src: string): boolean {
  const lines = src.split('\n')
  let offset = 0
  for (const line of lines) {
    const t = line.trim()
    const skip = t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || NOTE.test(line)
    if (!skip) {
      if (CLOCK_READ.test(line)) return true
      for (const m of line.matchAll(FORMAT_CALL)) {
        const open = offset + (m.index ?? 0) + m[0].length - 1
        if (!callText(src, open).includes('timeZone')) return true
      }
    }
    offset += line.length + 1
  }
  return false
}

const files = ['app', 'components', 'hooks', 'utils', 'lib', 'contexts']
  .flatMap(dir => sources(join(ROOT, dir)))
  .map(file => file.slice(ROOT.length + 1))
  .filter(file => file !== 'utils/cityTime.ts' && file !== 'utils/dateFormat.ts')
  .filter(file => usesDeviceZone(readFileSync(join(ROOT, file), 'utf8')))

describe('game times in the city zone (#527)', () => {
  it('spots device-zone clock reads and formatting', () => {
    expect(usesDeviceZone('const h = d.getHours()')).toBe(true)
    expect(usesDeviceZone("formatTime(d, { hour: 'numeric' })")).toBe(true)
    expect(usesDeviceZone("formatTime(d, { hour: 'numeric', timeZone: zone })")).toBe(false)
    expect(usesDeviceZone('cityTime(d)')).toBe(false)
    expect(usesDeviceZone('const day = d.getDate()')).toBe(false)
    expect(usesDeviceZone('// d.getHours()')).toBe(false)
    expect(usesDeviceZone("formatTime(d, {\n  hour: 'numeric', timeZone: zone,\n})")).toBe(false)
    expect(usesDeviceZone('const w = cell.getDay() // wall clock: built from y, m, d')).toBe(false)
    expect(usesDeviceZone('const w = cell.getDay() // just because')).toBe(true)
  })

  it('no file shows a time on the phone\'s clock without a note saying why', () => {
    expect(files).toEqual([])
  })
})

describe('utils/cityTime', () => {
  afterEach(() => setCityTimeZone(null))

  it('every covered city has a zone, and the default is the pilot\'s', () => {
    for (const r of FEED_REGIONS) expect(r.timeZone).toMatch(/^[A-Z][a-z]+\/[A-Za-z_]+$/)
    expect(cityTimeZone()).toBe('America/Chicago')
    expect(regionTimeZone('nowhere')).toBe('America/Chicago')
  })

  it('reads wall-clock fields in the city whatever the device zone (this suite also runs in UTC, Tokyo and LA)', () => {
    const sevenPm = cityWall(2026, 12, 5, 19, 0)
    expect(cityParts(sevenPm)).toEqual({ year: 2026, month: 12, day: 5, hour: 19, minute: 0, weekday: 6 })
    expect(cityTime(sevenPm)).toBe('7:00 PM')
    expect(cityDate(sevenPm)).toBe('Sat, Dec 5')
    expect(cityDateKey(sevenPm)).toBe('2026-12-05')
    expect(cityClock(cityWall(2026, 12, 5, 18, 30))).toBe('6:30pm')
    expect(cityClock(cityWall(2026, 12, 5, 9, 0))).toBe('9am')
  })

  it('today is the city\'s day: 11:30 PM in Austin is not tomorrow in London', () => {
    expect(cityToday(cityWall(2026, 12, 5, 23, 30))).toBe('2026-12-05')
    expect(cityToday(cityWall(2026, 12, 6, 0, 5))).toBe('2026-12-06')
  })

  it('handles DST days', () => {
    expect(cityTime(cityWall(2026, 3, 8, 3, 30))).toBe('3:30 AM')
    expect(cityTime(cityWall(2026, 11, 1, 1, 30))).toBe('1:30 AM')
  })

  it('a city in another zone is a config line', () => {
    setCityTimeZone('America/Los_Angeles')
    expect(cityTime(cityWall(2026, 12, 5, 19, 0, 'America/Los_Angeles'))).toBe('7:00 PM')
  })

  it('adds the phone\'s own time only when it differs', () => {
    const at = cityWall(2026, 12, 7, 19, 30)
    expect(deviceTimeIfDifferent(at, 'America/Chicago', 'America/Chicago')).toBeNull()
    expect(deviceTimeIfDifferent(at, 'America/Chicago', 'America/Los_Angeles')).toBe('5:30 PM')
    expect(deviceTimeIfDifferent(at, 'America/Chicago', 'Europe/London')).toBe('1:30 AM')
  })

  it('steps date keys across month and year ends', () => {
    expect(nextDateKey('2026-12-31')).toBe('2027-01-01')
    expect(nextDateKey('2026-02-28', 1)).toBe('2026-03-01')
    expect(nextDateKey('2026-12-05', 7)).toBe('2026-12-12')
  })

  it('the host form keeps the city\'s wall clock: 7:00 PM typed on any phone is 7:00 PM at the court (part 2)', () => {
    const wall = new Date(2026, 11, 12, 19, 0) // what the picker holds after the host picks Sat 7:00 PM
    expect(fromCityWall(wall).toISOString()).toBe(cityWall(2026, 12, 12, 19, 0).toISOString())
    expect(toCityWall(cityWall(2026, 12, 12, 19, 0)).getHours()).toBe(19)
    // Round trip across both clock changes.
    for (const at of [cityWall(2026, 3, 8, 3, 30), cityWall(2026, 11, 1, 0, 30), cityWall(2026, 11, 1, 3, 0)]) {
      expect(fromCityWall(toCityWall(at)).getTime()).toBe(at.getTime())
    }
  })

  it('a weekly series stays at 7:00 PM in the city across the fall-back change', () => {
    const form = { ...emptyForm(cityWall(2026, 10, 20, 9, 0)), date: toCityWall(cityWall(2026, 10, 27, 19, 0)) }
    const dates = eventDates(form, { enabled: true, days: [2], cadence: 'weekly', endDate: new Date(2026, 10, 10, 23, 0) })
    expect(dates.map(d => cityTime(d))).toEqual(['7:00 PM', '7:00 PM', '7:00 PM'])
    expect(formStart(form).toISOString()).toBe(cityWall(2026, 10, 27, 19, 0).toISOString())
  })
})
