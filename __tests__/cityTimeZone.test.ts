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

/** Files that still use the device's zone (some only for calendar math or their own timestamps). Only shrinks. */
const NOT_YET = new Set<string>([
  'app/(app)/(tabs)/settings/payments.tsx',
  'app/(app)/scores/[id]/index.tsx',
  'app/(app)/tournaments.tsx',
  'components/ClubPostCard.tsx',
  'components/DatePickerField.web.tsx',
  'components/ExternalProgramCard.tsx',
  'components/MessageBubble.tsx',
  'components/club/PollBlock.tsx',
  'components/event/ForecastRow.tsx',
  'components/events/CalendarPagers.tsx',
  'components/events/EventsHeader.tsx',
  'components/events/FeedDay.tsx',
  'components/events/FeedDaySheet.tsx',
  'components/metrics/ReportsPanel.tsx',
  'components/profile/TrophyCase.tsx',
  'components/programs/ProgramSheet.tsx',
  'components/tournament/MatchEditForm.tsx',
  'components/tournament/OverviewTab.tsx',
  'components/tournament/ScheduleTab.tsx',
  'components/tournament/TournamentHero.tsx',
  'components/tournament/create/PreviewStep.tsx',
  'lib/schelagg.ts',
  'lib/scoresheet/copySteps.ts',
  'lib/scoresheet/officialLayout.ts',
  'lib/scoresheet/teamStore.ts',
  'utils/adFree.ts',
  'utils/calendarWeeks.ts',
  'utils/chatUtils.ts',
  'utils/courts.ts',
  'utils/crashRecovery.ts',
  'utils/eventShare.ts',
  'utils/feedDays.ts',
  'utils/feedFirstMonths.ts',
  'utils/feedFirstSpan.ts',
  'utils/feedWindow.ts',
  'utils/hostForm.ts',
  'utils/index.ts',
  'utils/metrics.ts',
  'utils/monthKeys.ts',
  'utils/notificationUtils.ts',
  'utils/recurrence.ts',
])

const DEVICE_ZONE = /\.(getHours|getMinutes|getDay|toDateString)\(\)|\bformat(Time|Date|DateTime)\((?![^)]*timeZone)/

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

export function usesDeviceZone(src: string): boolean {
  return src.split('\n').some(line => {
    const t = line.trim()
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return false
    return DEVICE_ZONE.test(line)
  })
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
  })

  it('no new file shows a time on the phone\'s clock', () => {
    expect(files.filter(f => !NOT_YET.has(f))).toEqual([])
  })

  it('the not-yet list only shrinks', () => {
    expect([...NOT_YET].filter(f => !files.includes(f))).toEqual([])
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
