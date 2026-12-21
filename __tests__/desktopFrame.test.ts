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
  // A guest's sign-in card is centred in the window, so the rail steps aside there (#470).
  expect(layout).toMatch(/const showLeftRail = !useIsNarrowWeb\(BREAKPOINTS\.leftRail\) && !signInPage/)
  expect(layout).not.toMatch(/<Sidebar\b/)
})

it('Chat is Messenger-style: the list takes the left rail\'s place, beside the open chat', () => {
  // Dec 21 2026: on desktop the list and the chat were two pages. The pane lives in the layout, so
  // it isn't rebuilt when the chat changes. In a browser: scripts/shots/chat-panes-flow.mjs.
  const layout = read('app/(app)/_layout.tsx')
  expect(layout).toMatch(/\? <ChatPane\b[^>]*\/>\s*: showLeftRail && <LeftRailSlot \/>/)
  expect(DESKTOP.chatList).toBeLessThan(BREAKPOINTS.sidebar / 2)
})

it('the Events feed is one centred column, never the whole width, with two cards per row', () => {
  const feed = read('components/events/EventsFeedDesktop.tsx')
  expect(feed).toMatch(/maxWidth: DESKTOP\.feedColumn/)
  // v2 (#470): two cards side by side inside the column (Bryan, Dec 3 2026).
  expect(feed).toMatch(/const HALF = \{ width: 'calc\(50% - 5px\)' \}/)
  expect(DESKTOP.feedColumn).toBeLessThanOrEqual(720)
})

it('creating lives on its page, not in the bars; guests get Sign in on every tab (#470)', () => {
  // Dec 3 2026: Create sat in the top bar on every tab, where Bryan wanted Sign in.
  const topBar = read('components/nav/TopBar.tsx')
  const tabBar = read('components/nav/TabBar.tsx')
  for (const bar of [topBar, tabBar]) {
    expect(bar).not.toMatch(/TOUR_TARGETS\.create|create-menu-button|CreateMenuList/)
  }
  expect(topBar).toMatch(/isGuest && \(/)
  expect(topBar).toMatch(/<SignInButton \/>/)
  expect(topBar).toMatch(/testID="top-bar-search"/)
  expect(read('app/(app)/(tabs)/(main)/index.tsx')).toMatch(/<HostButton wide=/)
  expect(read('components/events/HostButton.tsx')).toMatch(/TOUR_TARGETS\.create/)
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
