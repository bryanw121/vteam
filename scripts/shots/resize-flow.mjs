#!/usr/bin/env node
// Turning a phone or narrowing a window keeps what you were doing (Dec 21 2026: crossing 768 px
// swapped the whole app for another copy, so half a form, a wizard's step, an open sheet and the
// tab you were on were gone). On the mocked export (`--dist dist-mock`): fill each form, cross
// 768 px both ways, and require the same values, step and address; the same for the tabs and a
// filtered feed; and a chat opened on desktop keeps its message on a phone, where Back opens the
// list. `--only <word>` runs the cases whose name has it.
import { IDS } from './fixtures/index.mjs'
import { addressOf, shownById, startFlow } from './lib/flow.mjs'

const flow = await startFlow()
const PHONE = { width: 390, height: 844 }
const SIDEWAYS = { width: 844, height: 390 }
const DESKTOP = { width: 1280, height: 800 }
const NARROW = { width: 700, height: 800 }

const box = page => page.locator('input, textarea').filter({ visible: true })
const FORMS = {
  'new game': { path: '/host', fill: async p => { await shownById(p, 'host-title-input').fill('Friday Fives') } },
  'new club': { path: '/club/create', fill: async p => { await shownById(p, 'club-name').fill('My new club'); await p.locator('textarea').first().fill('About us') } },
  // Wide shows both steps; narrowed, the one being typed in, and the other's values wait behind it.
  'new tournament, step 2': {
    folds: true,
    path: '/tournament/create',
    fill: async p => {
      await box(p).first().fill('Winter Cup')
      await shownById(p, 'tournament-day').fill('2027-02-06')
      await shownById(p, 'tournament-time').fill('09:00')
      // A wide window shows both steps at once, with no Next.
      const next = shownById(p, 'tournament-wizard-continue')
      if (await next.count()) await next.click()
      await shownById(p, 'tournament-note').fill('Bring water')
    },
  },
  'club edit': { path: `/club/${IDS.club.eastside}`, fill: async p => { await shownById(p, 'club-edit').click(); await box(p).first().fill('Renamed club') } },
  'profile editor': { path: '/profile?edit=1', fill: async p => { await box(p).first().fill('Mayaaa') } },
  feedback: { path: '/settings/feedback', fill: async p => { await box(p).first().fill('It broke') } },
  'chat message': { path: `/chat/${IDS.conversation.jordan}`, fill: async p => { await p.getByRole('textbox', { name: 'Message' }).fill('half a thought') } },
  'game comment': { path: `/event/${IDS.event.sundaySand}?tab=discussion`, fill: async p => { await p.locator('textarea').filter({ visible: true }).first().fill('On my way') } },
}
const PAGES = ['/profile', '/clubs', '/?type=tournament', '/settings/account', '/tournaments?view=past', `/club/${IDS.club.eastside}`, `/event/${IDS.event.sundaySand}?tab=people`, `/chat/${IDS.conversation.jordan}`]
const WAYS = [['phone turned and back', [PHONE, SIDEWAYS, PHONE], true], ['window narrowed and back', [DESKTOP, NARROW, DESKTOP], false]]

/** What must not change: the typed values, a wizard's step, the address. */
const doing = async page => ({
  values: await page.evaluate(() => [...document.querySelectorAll('input:not([data-testid="top-bar-search"]), textarea')].filter(e => e.getBoundingClientRect().height > 0).map(e => e.value).filter(Boolean)),
  step: await page.evaluate(() => document.body.innerText.match(/Step \d/i)?.[0] ?? null),
  address: addressOf(page),
})
const settle = page => page.waitForTimeout(1200)
const wants = name => !flow.only || name.includes(flow.only)

for (const [name, form] of Object.entries(FORMS).filter(([n]) => wants(n))) {
  for (const [way, sizes, touch] of WAYS) {
    await flow.check(`${name}, ${way}`, sizes[0], async (page, problem) => {
      await page.goto(flow.url + form.path)
      await settle(page)
      await form.fill(page)
      await page.waitForTimeout(400)
      const before = await doing(page)
      if (name.includes('step 2') && touch && !/2/.test(before.step ?? '')) problem(`at ${before.step}, not step 2: the case is broken`)
      if (!before.values.length && !before.step) problem('nothing was typed: the case is broken')
      for (const size of sizes.slice(1)) {
        await page.setViewportSize(size)
        await settle(page)
        const after = await doing(page)
        if (form.folds && !touch && size.width < sizes[0].width) {
          if (after.step !== 'Step 2' || !after.values.includes('Bring water')) problem(`at ${size.width} px it shows ${after.step} with ${JSON.stringify(after.values)}, not the step being typed in`)
          continue
        }
        for (const k of Object.keys(before)) if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) problem(`at ${size.width} px the ${k} went from ${JSON.stringify(before[k])} to ${JSON.stringify(after[k])}`)
      }
    }, { touch })
  }
}

for (const path of PAGES.filter(wants)) {
  for (const [way, sizes, touch] of [...WAYS, ['opened sideways, turned upright', [SIDEWAYS, PHONE], true]]) {
    await flow.check(`${path}, ${way}`, sizes[0], async (page, problem) => {
      await page.goto(flow.url + path)
      await settle(page)
      const before = addressOf(page)
      const entries = await page.evaluate(() => history.length)
      for (const size of sizes.slice(1)) {
        await page.setViewportSize(size)
        await settle(page)
        if (addressOf(page) !== before) problem(`at ${size.width} px the address went from ${before} to ${addressOf(page)}`)
        const words = await page.evaluate(() => document.body.innerText.trim().length)
        if (words < 40) problem(`at ${size.width} px the page is empty`)
      }
      const added = await page.evaluate(() => history.length) - entries
      if (added) problem(`${added} entries were added behind Back`)
    }, { touch })
  }
}

if (wants('chat')) {
  await flow.check('chat opened on desktop, then a phone: Back opens the list', DESKTOP, async (page, problem) => {
    await page.goto(`${flow.url}/`)
    await shownById(page, 'event-card').first().click()
    await page.waitForURL(/\/event\//)
    await shownById(page, 'top-bar-tab-chat').click()
    await page.waitForURL(/\/chat\/[^/]+$/)
    await page.getByRole('textbox', { name: 'Message' }).fill('half a thought')
    await page.setViewportSize(PHONE)
    await settle(page)
    if (await page.getByRole('textbox', { name: 'Message' }).inputValue() !== 'half a thought') problem('the message was lost')
    await page.getByRole('button', { name: 'Back to chats' }).click()
    await settle(page)
    if (addressOf(page) !== '/chat') problem(`Back went to ${addressOf(page)}`)
    if (!(await shownById(page, 'conversation-row').count())) problem('the list is not on screen')
  })
  await flow.check('the chat list on a phone, turned sideways: opens a chat beside it', PHONE, async (page, problem) => {
    await page.goto(`${flow.url}/`)
    await shownById(page, 'tab-chat').click()
    await settle(page)
    await page.setViewportSize(SIDEWAYS)
    await page.waitForURL(/\/chat\/[^/]+$/)
    await shownById(page, 'chat-pane').waitFor()
    await page.setViewportSize(PHONE)
    await settle(page)
    await page.getByRole('button', { name: 'Back to chats' }).click()
    await settle(page)
    if (addressOf(page) !== '/chat') problem(`Back went to ${addressOf(page)}`)
  }, { touch: true })
}
if (wants('sheet')) {
  await flow.check('an open Filter sheet stays open', PHONE, async (page, problem) => {
    await page.goto(`${flow.url}/`)
    await shownById(page, 'feed-filter-button').first().click()
    await shownById(page, 'bottom-sheet').waitFor()
    for (const size of [SIDEWAYS, PHONE]) {
      await page.setViewportSize(size)
      await settle(page)
      if (await shownById(page, 'bottom-sheet').count() !== 1) problem(`closed at ${size.width} px`)
    }
  }, { touch: true })
}

await flow.finish('Turning a phone or narrowing a window')
