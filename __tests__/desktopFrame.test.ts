/**
 * Wide web (Dec 2 2026, after Facebook's desktop layout): a top bar instead of the side menu,
 * a left rail on big screens, and the Events feed in one centred column. Before it, every
 * screen stretched across a 27" monitor with two cards per row.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { BREAKPOINTS, DESKTOP } from '../constants'

const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8')

it('the wide layout is the top bar, the left rail and the screen', () => {
  const layout = read('app/(app)/_layout.tsx')
  expect(layout).toMatch(/<TopBar\b/)
  expect(layout).toMatch(/showLeftRail && <LeftRailSlot \/>/)
  expect(layout).not.toMatch(/<Sidebar\b/)
})

it('the Events feed is one centred column, never the whole width', () => {
  const feed = read('components/events/EventsFeedDesktop.tsx')
  expect(feed).toMatch(/maxWidth: DESKTOP\.feedColumn/)
  expect(feed).not.toMatch(/calc\(50%/)
  expect(DESKTOP.feedColumn).toBeLessThanOrEqual(720)
})

it('the rails appear in order as the window widens', () => {
  expect(BREAKPOINTS.sidebar).toBeLessThan(BREAKPOINTS.leftRail)
  // Left rail + feed + right rail (320) + gutters fit at the left rail's breakpoint.
  expect(DESKTOP.leftRail + DESKTOP.feedColumn + 48 + 320).toBeLessThanOrEqual(BREAKPOINTS.leftRail + 100)
})

it('browser checks find the tabs by testID, not by a label the top bar no longer shows', () => {
  // Dec 2 2026: the top bar draws the tabs as icons, and e2e's sign-in waited for the text
  // "Events" from the old side menu. Look tabs up with `top-bar-tab-<key>` (or `.or()` it).
  const { readdirSync } = require('fs') as typeof import('fs')
  const files = readdirSync(resolve(__dirname, '../e2e'), { recursive: true }) as string[]
  const offenders = files.filter(f => /\.ts$/.test(f)).flatMap(f =>
    read(`e2e/${f}`).split('\n')
      .filter(line => (
        // A tab by its label alone (the top bar shows icons)…
        (/getByText\('(Events|Clubs|Chat|Profile)'/.test(line) && !/\.or\(page\.getByText/.test(line))
        // …or a left rail label anywhere on the page: the rail shows it too, so scope it with a testID.
        || (/getByText\('(Book a court|Games I played|Friends|Tournaments|Leagues|Cheers)'/.test(line) && !/getByTestId\(/.test(line))
      ))
      .map(line => `${f}: ${line.trim()}`))
  expect(offenders).toEqual([])
})

it('every page but Events is centred and at most DESKTOP.page wide', () => {
  const layout = read('app/(app)/_layout.tsx')
  expect(layout).toMatch(/pathname !== routes\.events\(\) && \{ maxWidth: DESKTOP\.page \}/)
  expect(DESKTOP.page).toBeLessThanOrEqual(1100)
})
