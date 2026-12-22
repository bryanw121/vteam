/**
 * The browser's Back closes an open sheet instead of leaving the page (Dec 21 2026). Runs
 * lib/sheetHistory on a small stand-in for the browser's history, where moving takes a moment as
 * it does in a browser; the real one is checked by scripts/shots/page-shell-flow.mjs.
 */
type Entry = { state: unknown; url: string }

function browser(asked = true, start: Entry[] = [{ state: null, url: '/before' }, { state: { id: 'p0' }, url: '/' }]) {
  const entries = [...start]
  let at = entries.length - 1
  const capture: ((e: unknown) => void)[] = []
  /** Pages the router was told about: what it shows after each move it hears. */
  const heard: string[] = []
  const history = {
    get state() { return entries[at].state },
    pushState(state: unknown, _t: string, url?: string) { entries.splice(at + 1, entries.length, { state, url: url ?? entries[at].url }); at++ },
    replaceState(state: unknown, _t: string, url?: string) { entries[at] = { state, url: url ?? entries[at].url } },
    go(n: number) {
      setTimeout(() => {
        if (!entries[at + n]) return
        at += n
        let stopped = false
        capture.forEach(l => l({ state: entries[at].state, stopImmediatePropagation: () => { stopped = true } }))
        if (!stopped) heard.push(entries[at].url)
      }, 5)
    },
    back() { history.go(-1) },
  }
  const win = { history, location: { get href() { return entries[at].url } }, addEventListener: (_n: string, l: (e: unknown) => void) => capture.push(l) }
  Object.assign(globalThis, { window: win })
  Object.defineProperty(globalThis, 'navigator', { value: { userActivation: { isActive: asked } }, configurable: true })
  let lib!: typeof import('../lib/sheetHistory')
  jest.isolateModules(() => { lib = require('../lib/sheetHistory') })
  const pushed: unknown[] = []
  lib.startSheetHistory(s => pushed.push(s))
  return { ...lib, history, heard, pushed, url: () => entries[at].url, left: () => entries.slice(0, at + 1).map(e => e.url), all: () => entries.map(e => e.url) }
}
/** A sheet as a screen has one: `close` hides it, which drops it from the history. */
function sheet(b: ReturnType<typeof browser>) {
  const s = { open: true, close: () => { if (s.open) { s.open = false; drop() } } }
  const drop = b.addSheet(() => s.close())
  return s
}
const settle = () => jest.advanceTimersByTime(1000)
const real = { window: (globalThis as { window?: unknown }).window, navigator: globalThis.navigator }

beforeEach(() => jest.useFakeTimers())
afterEach(() => {
  jest.useRealTimers()
  Object.assign(globalThis, { window: real.window })
  Object.defineProperty(globalThis, 'navigator', { value: real.navigator, configurable: true })
})

it('Back closes the sheet, the next Back leaves, and the router hears only the second', () => {
  const b = browser()
  const s = sheet(b)
  b.history.back(); settle()
  expect([s.open, b.url(), b.heard]).toEqual([false, '/', []])
  b.history.back(); settle()
  expect(b.heard).toEqual(['/before'])
})

it('sheets on sheets close one at a time', () => {
  const b = browser()
  const [one, two] = [sheet(b), sheet(b)]
  b.history.back(); settle()
  expect([one.open, two.open]).toEqual([true, false])
  b.history.back(); settle()
  expect([one.open, b.left()]).toEqual([false, ['/before', '/']])
})

it('closed by hand, one or several, however fast: nothing is left behind Back', () => {
  const b = browser()
  for (let i = 0; i < 4; i++) sheet(b).close()
  const [one, two] = [sheet(b), sheet(b)]
  one.close(); two.close()
  settle()
  expect([b.left(), b.heard]).toEqual([['/before', '/'], []])
})

it('Back pressed right after closing leaves the page', () => {
  const b = browser()
  sheet(b).close()
  b.history.back(); settle()
  expect(b.heard).toEqual(['/before'])
})

it('Forward onto a closed sheet stays on the page', () => {
  const b = browser()
  sheet(b)
  b.history.back(); settle()
  b.history.go(1); settle()
  expect([b.left(), b.heard]).toEqual([['/before', '/'], []])
})

it.each([0, 50, 102, 104, 200])('a page opened from a sheet %i ms after it closes: Back returns to the page under it', wait => {
  const b = browser()
  const s = sheet(b)
  s.close()
  jest.advanceTimersByTime(wait)
  b.history.pushState({ id: 'p1' }, '', '/host')
  settle()
  expect([b.left(), b.pushed]).toEqual([['/before', '/', '/host'], [{ id: 'p1' }]])
  b.history.back(); settle()
  expect([b.url(), b.heard]).toEqual(['/', ['/']])
})

it('a page opened from a sheet on a sheet: one Back returns to the page under both', () => {
  const b = browser()
  const [one, two] = [sheet(b), sheet(b)]
  one.close(); two.close()
  b.history.pushState({ id: 'p1' }, '', '/host')
  settle()
  b.history.back(); settle()
  expect(b.left()).toEqual(['/before', '/'])
})

it('an address written while the sheet is open is the page\'s after it closes', () => {
  const b = browser()
  const s = sheet(b)
  b.history.replaceState({ id: 'p0' }, '', '/?type=tournament')
  s.close(); settle()
  expect([b.left(), b.history.state]).toEqual([['/before', '/?type=tournament'], { id: 'p0' }])
})

it("the app's Back leaves with a question still open over the page", () => {
  const b = browser()
  const s = sheet(b)
  s.close()
  b.backOverSheets(); settle()
  expect([b.heard, b.left()]).toEqual([['/before'], ['/before']])
})

it('a sheet nobody asked for adds no entry', () => {
  const b = browser(false)
  sheet(b)
  expect(b.all()).toEqual(['/before', '/'])
})

it('reloaded with a sheet open: the entry is an ordinary one', () => {
  const b = browser(true, [{ state: { id: 'p0' }, url: '/' }, { state: { id: 'p0', sheets: 1 }, url: '/' }])
  settle()
  expect(b.history.state).toEqual({ id: 'p0' })
})
