/**
 * Desktop Profile (Dec 5 2026, Bryan: "on desktop view this looks uneven"). The hero sat at the
 * left with its badges centred under it, trophies took a narrow column whose empty space ran the
 * length of the menu beside it, and the left rail listed Games I played, Friends and Cheers right
 * next to the same rows in the menu. Profile is now one centred column with a centred hero, and
 * the rail never repeats a link the page on screen already has.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { DESKTOP } from '../constants/layout'
import { PROFILE_MENU_SECTIONS } from '../constants/profileMenu'
import { visibleShortcuts } from '../components/nav/LeftRail'
import { BREAKPOINTS } from '../constants/layout'
import { columnContentCentre } from '../utils/desktopColumn'

const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8')
const PROFILE_PAGES = ['app/(app)/(tabs)/(main)/profile/index.tsx', 'app/(app)/profile/[id].tsx']

it('both profile pages are one centred column on wide web, hero centred', () => {
  for (const page of PROFILE_PAGES) {
    const src = read(page)
    expect(src).toMatch(/wide && windowCentredColumn\(DESKTOP\.profileColumn, railShown, theme\.spacing\.lg\)/)
    expect(src).toMatch(/const railShown = Platform\.OS === 'web' && !useIsNarrowWeb\(BREAKPOINTS\.leftRail\)/)
    expect(src).toMatch(/centered=\{wide\}/)
    // No side-by-side split: a short column beside a long one leaves a hole.
    expect(src).not.toMatch(/profileSideColumn|profileMainColumn|profileColumns\b/)
  }
  expect(DESKTOP.profileColumn).toBeLessThanOrEqual(720)
})

it('the column is centred on the window, not on the space beside the left rail', () => {
  // Dec 5 2026: centred beside the rail, Profile sat 150 px right of the window's middle.
  for (const width of [BREAKPOINTS.leftRail, 1440, 1728, 2560]) {
    expect(columnContentCentre(width, DESKTOP.profileColumn, true, 24)).toBeCloseTo(width / 2, 5)
  }
  // Between the sidebar and left rail breakpoints there is no rail: plain centre.
  expect(columnContentCentre(1000, DESKTOP.profileColumn, false, 24)).toBeCloseTo(500, 5)
})

it("the left rail never repeats a link the Profile menu has, while Profile is on screen", () => {
  const onProfile = visibleShortcuts('/profile', false)
  const repeated = onProfile.filter(s => s.section && PROFILE_MENU_SECTIONS.includes(s.section))
  expect(repeated.map(s => s.label)).toEqual([])
  // Elsewhere they stay: the rail is how people reach them from Events, Clubs and Chat.
  expect(visibleShortcuts('/', false).map(s => s.label)).toEqual(
    expect.arrayContaining(['Games I played', 'Friends', 'Cheers']),
  )
  expect(onProfile.map(s => s.label)).toEqual(expect.arrayContaining(['Tournaments', 'Leagues', 'Book a court']))
})

it('every rail shortcut to a settings screen says which one, so the check above sees it', () => {
  const rail = read('components/nav/LeftRail.tsx')
  for (const m of rail.matchAll(/href: routes\.settings\('(\w+)'\)[^}]*\}/g)) {
    expect(m[0]).toContain(`section: '${m[1]}'`)
  }
})
