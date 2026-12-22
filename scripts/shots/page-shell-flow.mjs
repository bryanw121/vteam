#!/usr/bin/env node
// The page around the content (Dec 21 2026), on the mocked export (`--dist dist-mock`):
// - Tab never walks into a hidden tab of a page, which slid the page sideways for good;
// - on a phone held sideways the open tab of a game or a tournament keeps room to read;
// - a double-click on a card opens its page once, and Back and the same card again still work;
// - a chat the player can't open says so, without a message box, and not while it is loading;
// - when the server fails, a page says so in the app's words: never the server's, never "none".
// - the browser's Back closes an open sheet and stays on the page; the next Back leaves it.
// `--only <word>` runs the cases whose name has it.
import { IDS } from './fixtures/index.mjs'
import { MOCK_SUPABASE_URL } from './lib/supabaseMock.mjs'
import { addressOf, shownById, startFlow } from './lib/flow.mjs'

const flow = await startFlow()
const PHONE = { width: 390, height: 844 }
const DESKTOP = { width: 1280, height: 800 }
const wants = name => !flow.only || name.includes(flow.only)
const run = (name, ...rest) => (wants(name) ? flow.check(name, ...rest) : undefined)
const EVENT = `/event/${IDS.event.sundaySand}`
const TOURNAMENT = `/tournament/${IDS.tournament.live ?? IDS.tournament.upcoming}`

const slid = page => page.evaluate(() => [...document.querySelectorAll('*')]
  .filter(e => e.scrollLeft !== 0 && getComputedStyle(e).overflowX === 'hidden').map(e => `${e.dataset.testid ?? e.tagName} by ${e.scrollLeft}px`))
for (const [name, path] of [['game', EVENT], ['tournament', TOURNAMENT]]) {
  for (const width of [390, 768, 1280]) {
    await run(`tab key on a ${name} at ${width}`, { width, height: 800 }, async (page, problem) => {
      await page.goto(flow.url + path)
      await page.waitForTimeout(2000)
      for (let i = 1; i <= 60; i++) {
        await page.keyboard.press('Tab')
        const moved = await slid(page)
        if (moved.length) return problem(`after ${i} presses the page slid sideways: ${moved.join(', ')}`)
      }
    })
  }
}

/** Height between the page's tabs and whatever is pinned under them (the footer or the message box). */
const MIN_ROOM = 120
for (const size of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  for (const [name, path, tab, floors] of [
    ['game details', EVENT, 'event-tab-details', ['join-event', 'leave-event']],
    ['game discussion', `${EVENT}?tab=discussion`, 'event-tab-discussion', ['discussion-input-pill']],
    ['tournament discussion', `/tournament/${IDS.tournament.upcoming}?tab=discussion`, 'tournament-tab-discussion', ['discussion-input-pill']],
  ]) {
    await run(`short window ${size.width}x${size.height}, ${name}`, size, async (page, problem) => {
      await page.goto(flow.url + path)
      await shownById(page, tab).waitFor()
      await page.waitForTimeout(1500)
      const room = await page.evaluate(({ tab, floors }) => {
        const seen = id => [...document.querySelectorAll(`[data-testid="${id}"]`)].find(e => e.getBoundingClientRect().height > 0)
        const field = [...document.querySelectorAll('textarea')].find(e => e.getBoundingClientRect().height > 0)
        const floor = floors.map(seen).find(Boolean) ?? field
        return (floor ? floor.getBoundingClientRect().top : innerHeight) - seen(tab).getBoundingClientRect().bottom
      }, { tab, floors })
      if (room < MIN_ROOM) problem(`${Math.round(room)} px between the tabs and the bottom bar, needs ${MIN_ROOM}`)
    }, { touch: true })
  }
}

for (const [device, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
  for (const [name, from, card] of [['game', '/', 'event-card'], ['club', '/clubs', /^club-tile-/], ['tournament', '/tournaments', /^tournament-row-/]]) {
    await run(`double click on a ${name} card, ${device}`, size, async (page, problem) => {
      await page.goto(flow.url + from)
      const target = shownById(page, card).first()
      await target.waitFor()
      await page.waitForTimeout(800)
      const entries = () => page.evaluate(() => history.length)
      const before = await entries()
      await target.dblclick()
      await page.waitForURL(u => u.pathname !== from)
      await page.waitForTimeout(800)
      const added = await entries() - before
      if (added !== 1) problem(`opened ${added} times`)
      const opened = new URL(page.url()).pathname
      await page.goBack()
      await page.waitForURL(u => u.pathname === from)
      await shownById(page, card).first().click()
      await page.waitForURL(u => u.pathname === opened).catch(() => problem('the same card did not open again after Back'))
    })
  }
  await run(`a chat that isn't yours, ${device}`, size, async (page, problem) => {
    for (const id of ['f1000000-0000-4000-8000-0000000000ff', 'not-a-chat']) {
      await page.goto(`${flow.url}/chat/${id}`)
      await shownById(page, 'chat-unavailable').waitFor().catch(() => problem(`/chat/${id} doesn't say it isn't available`))
      if (await page.getByRole('textbox', { name: 'Message' }).filter({ visible: true }).count()) problem(`/chat/${id} has a message box`)
    }
    await shownById(page, 'chat-unavailable').getByRole('button').click()
    await page.waitForURL(u => u.pathname.startsWith('/chat') && !u.pathname.endsWith('not-a-chat'))
  })
  await run(`your own chat never says it isn't available, ${device}`, size, async (page, problem) => {
    await page.addInitScript(() => {
      new MutationObserver(() => { if (document.querySelector('[data-testid="chat-unavailable"]')) window.__saidUnavailable = true })
        .observe(document, { childList: true, subtree: true })
    })
    await page.goto(`${flow.url}/chat/${IDS.conversation.jordan}`)
    await page.getByRole('textbox', { name: 'Message' }).filter({ visible: true }).waitFor()
    await page.waitForTimeout(1500)
    if (await page.evaluate(() => window.__saidUnavailable)) problem('it did, while loading')
  }, {
    before: page => page.route(`${MOCK_SUPABASE_URL}/**`, async r => {
      if (r.request().method() !== 'OPTIONS') await new Promise(f => setTimeout(f, 700))
      await r.fallback()
    }),
  })
}

// The browser's Back with a sheet open (lib/sheetHistory).
const sheet = page => page.getByTestId('bottom-sheet').filter({ visible: true })
const gone = (page, problem, what) => sheet(page).waitFor({ state: 'detached' }).catch(() => problem(`${what}: the sheet is still open`))
const at = (page, want, problem, what) => { if (addressOf(page) !== want) problem(`${what}: on ${addressOf(page)}, not ${want}`) }
for (const [device, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
  await run(`back closes a sheet, ${device}`, size, async (page, problem) => {
    await page.goto(`${flow.url}/clubs`)
    await shownById(page, device === 'phone' ? 'tab-events' : 'top-bar-tab-events').click()
    const card = shownById(page, 'event-card').first()
    await card.click()
    await shownById(page, 'event-share-button').waitFor()
    const game = addressOf(page)
    const share = async () => { await shownById(page, 'event-share-button').click(); await sheet(page).waitFor() }
    // A sheet listens for Escape once it has faded in.
    const escape = async () => { await page.waitForTimeout(500); await page.keyboard.press('Escape'); await gone(page, problem, 'Escape') }
    await share()
    await page.goBack()
    await gone(page, problem, 'Back')
    at(page, game, problem, 'Back with the sheet open')
    await page.goForward().catch(() => {})
    await page.waitForTimeout(500)
    at(page, game, problem, 'Forward after that')
    if (await sheet(page).count()) problem('Forward opened something')
    // Closed by hand, and opened and closed fast: nothing is left behind Back.
    await share()
    await escape()
    for (let i = 0; i < 3; i++) { await share(); await page.getByTestId('bottom-sheet-backdrop').click({ position: { x: 5, y: 5 } }) }
    await gone(page, problem, 'a tap outside')
    await page.waitForTimeout(500)
    at(page, game, problem, 'after closing by hand')
    await page.goBack()
    await page.waitForURL(u => u.pathname === '/').catch(() => problem(`the next Back went to ${addressOf(page)}, not Events`))
    await page.goForward()
    await page.waitForURL(u => u.pathname.startsWith('/event/')).catch(() => problem('Forward did not return to the game'))
    // The app's own Back, and Back pressed right after closing.
    await share()
    await escape()
    await page.getByTestId('event-back-button').filter({ visible: true }).click()
    await page.waitForURL(u => u.pathname === '/').catch(() => problem(`the app's Back after a sheet went to ${addressOf(page)}`))
    await page.waitForTimeout(500)
    at(page, '/', problem, "a moment after the app's Back")
  })
  await run(`a page opened from a sheet, ${device}`, size, async (page, problem) => {
    await page.goto(`${flow.url}/`)
    await shownById(page, 'create-menu-button').click()
    await sheet(page).waitFor()
    await sheet(page).getByText('Open Play').click()
    await page.waitForURL(u => u.pathname === '/host')
    await page.waitForTimeout(500)
    at(page, '/host?maxAttendees=18', problem, 'a moment after opening it')
    await page.goBack()
    await page.waitForURL(u => u.pathname === '/').catch(() => problem(`Back went to ${addressOf(page)}`))
    await page.waitForTimeout(500)
    at(page, '/', problem, 'Back')
    await shownById(page, 'create-menu-button').waitFor().catch(() => problem('Events is not on screen'))
  })
  await run(`a sheet with an address of its own, ${device}`, size, async (page, problem) => {
    await page.goto(`${flow.url}/`)
    await shownById(page, 'external-session-card').first().click()
    await sheet(page).waitFor()
    await page.waitForURL(u => u.searchParams.has('session'))
    await page.waitForTimeout(300)
    await page.goBack()
    await gone(page, problem, 'Back')
    await page.waitForTimeout(600)
    at(page, '/', problem, 'Back')
    if (await sheet(page).count()) problem('it opened again')
    await shownById(page, 'feed-filter-button').first().click()
    await sheet(page).waitFor()
    await shownById(page, 'filter-tournament').click()
    await page.waitForTimeout(500)
    await page.keyboard.press('Escape')
    await gone(page, problem, 'Escape')
    await page.waitForTimeout(600)
    const filtered = addressOf(page)
    if (!/type=tournament/.test(filtered)) problem(`the filter left the address: ${filtered}`)
  })
}

const failing = page => page.route(`${MOCK_SUPABASE_URL}/rest/**`, r => (r.request().method() === 'OPTIONS'
  ? r.fallback()
  : r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"message":"boom"}' })))
for (const [name, path] of [
  ['a game', EVENT], ['a tournament', TOURNAMENT], ['a club', `/club/${IDS.club.eastside}`], ['blocked people', '/settings/silenced'],
  ['hidden in feed', '/settings/hidden'], ['friends', '/settings/friends'], ['games you host', '/settings/hosted'], ['games you played', '/settings/history'],
  ['cheers', '/settings/cheers'], ['payments', '/settings/payments'], ['badges', '/settings/badges'], ['notifications', '/notifications'], ['chat', '/chat'], ['clubs', '/clubs'], ['tournaments', '/tournaments'],
]) {
  await run(`server failing on ${name}`, PHONE, async (page, problem) => {
    await page.goto(flow.url + path)
    await page.waitForTimeout(6000)
    const words = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))
    if (/boom/.test(words)) problem("shows the server's own error text")
    if (/\b(No one blocked|Nothing hidden|No (upcoming |past )?\w+ yet|No tournaments|No clubs|No chats)/i.test(words)) problem(`says there is nothing, when it couldn't read: "${words.slice(0, 160)}"`)
    if (!(await page.getByRole('button', { name: /retry|try again/i }).filter({ visible: true }).count())) problem(`no way to try again: "${words.slice(0, 160)}"`)
  }, { before: failing })
}

await flow.finish('The page around the content')
