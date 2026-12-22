/**
 * Web: the browser's Back closes an open sheet instead of leaving the page (Dec 21 2026).
 *
 * An open sheet adds a history entry for the same page: the page's own entry with `sheets: n` in
 * its state (n: how many are open), so Back takes one away and the top sheet closes. Expo Router
 * never hears about these entries, since the page is the same one:
 * - a page opened from a sheet takes the sheet's entry, so Back from it returns to the page;
 * - a sheet closed any other way takes its entry with it a moment later (`tidy`); what is pushed or
 *   replaced while the browser is on its way back waits until it is there;
 * - an address written while a sheet is open (`?session=`) moves to the page's entry with it;
 * - Forward onto a closed sheet's entry steps straight back.
 * A sheet that opened by itself, without a tap, gets none: browsers skip, on Back, a page that adds
 * entries unasked, and Back would leave vteam. Used through `useBackCloses`; the only other caller
 * is lib/backNav.web, which owns the wrapped `pushState`.
 */
type State = { id?: string; sheets?: number } | null
type Sheet = { close: () => void }

const TIDY_MS = 100
let open: Sheet[] = []
/** The entry on show, as last written: its page and how many sheets it stands for. */
let here = { id: undefined as string | undefined, url: '', sheets: 0 }
/** The browser is on its way back over closed sheets' entries. */
let leaving = false
let waiting: (() => void)[] = []
let timer: ReturnType<typeof setTimeout> | undefined

let push: History['pushState']
let replace: History['replaceState']

function note(): void {
  const state = window.history.state as State
  here = { id: state?.id, url: window.location.href, sheets: state?.sheets ?? 0 }
}

function write(how: History['pushState'], id: string | undefined, sheets: number, url?: string | URL | null): void {
  how(sheets ? { id, sheets } : { id }, '', url)
  note()
}

function whenThere(run: () => void): void {
  if (leaving) waiting.push(run)
  else run()
}

/** Drop the entries of sheets that are no longer open. */
function tidy(): void {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (leaving || here.sheets <= open.length) return
    leaving = true
    window.history.go(open.length - here.sheets)
  }, TIDY_MS)
}

function onPopState(e: PopStateEvent): void {
  const state = e.state as State
  const before = here
  const samePage = !!state?.id && state.id === before.id
  const sheets = state?.sheets ?? 0
  if (samePage) {
    e.stopImmediatePropagation()
    // The page's entry catches up with an address written while the sheet was open.
    write(replace, before.id, sheets, before.url)
  } else {
    note()
  }
  if (leaving) {
    leaving = false
    waiting.splice(0).forEach(run => run())
  } else if (samePage && sheets < before.sheets) {
    const top = open.slice(sheets - before.sheets).reverse()
    // The sheet had just been closed: this Back was meant for the page.
    if (!top.length && !sheets) window.history.back()
    top.forEach(s => s.close())
  }
  tidy()
}

/** Once, before the first navigation; `pushed` hears each entry the app adds. */
export function startSheetHistory(pushed: (state: unknown) => void): void {
  push = window.history.pushState.bind(window.history)
  replace = window.history.replaceState.bind(window.history)
  // Reloaded with a sheet open: that entry is an ordinary one now.
  if ((window.history.state as State)?.sheets) write(replace, (window.history.state as State)?.id, 0)
  note()
  window.history.pushState = (state, _unused, url) => whenThere(() => {
    write(here.sheets ? replace : push, (state as State)?.id, 0, url)
    pushed(state)
  })
  window.history.replaceState = (state, _unused, url) => whenThere(() => write(replace, (state as State)?.id, here.sheets, url))
  window.addEventListener('popstate', onPopState, true)
}

/** A sheet opened; call the result when it closes. */
export function addSheet(close: () => void): () => void {
  const sheet = { close }
  open = [...open, sheet]
  if (!push) return () => {}
  if (navigator.userActivation?.isActive !== false) {
    whenThere(() => { if (open.includes(sheet) && here.sheets < open.length) write(push, here.id, here.sheets + 1) })
  }
  return () => {
    open = open.filter(s => s !== sheet)
    tidy()
  }
}

/** Back to the page before, over the entries of any sheet still open or just closed. */
export function backOverSheets(): void {
  whenThere(() => window.history.go(-1 - here.sheets))
}
