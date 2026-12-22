/**
 * A double-click on a card opens its page once (Dec 21 2026: it opened twice, so Back showed the
 * same game again). In a browser: scripts/shots/page-shell-flow.mjs.
 */
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { __resetOpenPage, notePath, openPage } from '../lib/openPage'

const push = jest.fn()
const tap = (href: string) => openPage({ push }, href as never)

beforeEach(() => { __resetOpenPage(); push.mockClear(); notePath('/') })

it('opens a page once, however fast the second tap', () => {
  tap('/event/1?from=/')
  tap('/event/1?from=/')
  notePath('/event/1')
  tap('/event/1?from=/')
  expect(push).toHaveBeenCalledTimes(1)
})

it('opens the same page again after going back, at once', () => {
  tap('/event/1')
  notePath('/event/1')
  notePath('/')
  tap('/event/1')
  expect(push).toHaveBeenCalledTimes(2)
})

it('opens another page, and another part of the page on show', () => {
  tap('/event/1')
  tap('/event/2')
  notePath('/event/2')
  tap('/event/2?tab=people')
  expect(push).toHaveBeenCalledTimes(3)
})

it('cards and rows open pages through openPage', () => {
  const root = join(__dirname, '..')
  const files = (dir: string): string[] => readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []
  })
  /** The room's own header and menu; leaves this list when that file is next changed. */
  const NOT_YET = ['app/(app)/chat/[id].tsx']
  const DIRECT = /router\.push\((?:[\w.]+ \? )?routes\.(event|eventFrom|tournament|club|profileOf|place)\(/
  const bad = ['app', 'components', 'hooks'].flatMap(d => files(join(root, d))).filter(p => DIRECT.test(readFileSync(p, 'utf8'))).map(p => p.slice(root.length + 1))
  expect(bad.filter(f => !NOT_YET.includes(f))).toEqual([])
})
