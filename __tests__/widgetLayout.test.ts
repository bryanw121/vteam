/**
 * The iPhone widget's layout (widgets/NextGameWidget.tsx) runs in the widget's own runtime as a
 * string, where a typo or a missing field only shows as a blank widget on someone's phone. So
 * here the string is run the way expo-widgets runs it: with the Expo UI components and modifiers
 * as globals, for every size, with and without a game, light and dark. It must draw the props'
 * words, call only names Expo UI really has, and read only fields the props have.
 */
import * as SwiftUI from '@expo/ui/swift-ui'
import * as Modifiers from '@expo/ui/swift-ui/modifiers'
import { nextGameWidget } from '../widgets/NextGameWidget'
import { NEXT_GAME_WIDGET, NO_WIDGET_GAME, WIDGET_EMPTY_PROPS } from '../constants/widget'
import type { NextGameWidgetProps } from '../types'

type Node = { type: string; props: Record<string, unknown> }
const widget = nextGameWidget as unknown as { name: string; layout: string; initialProps: NextGameWidgetProps }
const layout = widget.layout

const FAMILIES = ['systemSmall', 'systemMedium', 'accessoryCircular', 'accessoryRectangular', 'accessoryInline'] as const

const GAME: NextGameWidgetProps = {
  v: 1,
  app: 'VTeam',
  label: 'Your next game',
  hasGame: true,
  game: {
    url: 'vteam://event/g1', title: 'Sand 6s at Pflugerville', when: 'Sat, Dec 12 · 6:30 PM', weekday: 'SAT', clock: '6:30', meridiem: 'PM',
    place: 'Pflugerville Sand Courts', surface: 'Sand', goingLabel: '10/12 going', fill: 10 / 12, spotsLabel: '2 spots left', soon: 'in 2 days', countdown: '2d',
  },
  nearby: { url: 'vteam://', headline: '3 games around Austin', detail: 'First at 6:00 PM · Grass 4s' },
}
const NO_GAME: NextGameWidgetProps = { ...GAME, hasGame: false, game: NO_WIDGET_GAME, label: 'Games near you today' }

/** Names the layout calls as components or modifiers: identifiers followed by `(` or passed to _jsx. */
function calledNames(src: string): string[] {
  const jsx = [...src.matchAll(/_jsxs?\((\w+)/g)].map(m => m[1])
  const calls = [...src.matchAll(/(?<![.\w$])([a-zA-Z]\w*)\(/g)].map(m => m[1])
  const local = new Set(['function', 'if', 'return', '_jsx', '_jsxs'])
  return [...new Set([...jsx, ...calls])].filter(n => !local.has(n))
}

function run(props: NextGameWidgetProps, env: Record<string, unknown>): { tree: Node; text: string; url: string | null } {
  const make = (type: string) => (p: Record<string, unknown>) => ({ type, props: p })
  const globals: Record<string, unknown> = {}
  for (const k of Object.keys(SwiftUI)) globals[k] = typeof (SwiftUI as Record<string, unknown>)[k] === 'function' ? k : undefined
  for (const k of calledNames(layout)) {
    if (k in SwiftUI) globals[k] = k
    else if (k in Modifiers) globals[k] = (...args: unknown[]) => ({ modifier: k, args })
  }
  globals.shapes = { capsule: () => ({ shape: 'capsule' }), roundedRectangle: () => ({ shape: 'rr' }) }
  const jsx = (type: string, p: Record<string, unknown>) => make(type)(p)
  const names = Object.keys(globals)
  // eslint-disable-next-line no-new-func
  const fn = new Function('_jsx', '_jsxs', ...names, `return (${layout})`)(jsx, jsx, ...names.map(n => globals[n]))
  const tree = fn(props, env) as Node
  const texts: string[] = []
  let url: string | null = null
  const walk = (n: unknown) => {
    if (n == null || n === false) return
    if (typeof n === 'string' || typeof n === 'number') { texts.push(String(n)); return }
    if (Array.isArray(n)) { n.forEach(walk); return }
    const node = n as Node
    for (const m of (node.props?.modifiers as Array<{ modifier: string; args: unknown[] }>) ?? []) {
      if (m.modifier === 'widgetURL') url = String(m.args[0])
    }
    walk(node.props?.children)
  }
  walk(tree)
  return { tree, text: texts.join(' | '), url }
}

it('is registered under the name app.json gives it, starting empty', () => {
  const app = require('../app.json').expo
  const entry = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-widgets')
  expect(entry[1].widgets.map((w: { name: string }) => w.name)).toEqual([NEXT_GAME_WIDGET])
  expect(entry[1].widgets[0].ios.initialLayout).toBe('./widgets/NextGameWidget.tsx')
  expect(widget.name).toBe(NEXT_GAME_WIDGET)
  expect(widget.initialProps).toEqual(WIDGET_EMPTY_PROPS)
  expect(typeof layout).toBe('string') // the 'widget' directive turned it into a string
})

it('calls only components and modifiers Expo UI has', () => {
  const unknown = calledNames(layout).filter(n => !(n in SwiftUI) && !(n in Modifiers) && n !== 'capsule')
  expect(unknown).toEqual([])
})

it('reads only fields the props have', () => {
  const allowed = new Set([...Object.keys(GAME), ...Object.keys(GAME.game!), ...Object.keys(GAME.nearby), 'widgetFamily', 'colorScheme', 'slice'])
  const read = [...layout.matchAll(/\b(?:props|game|nearby|env)\.(\w+)/g)].map(m => m[1])
  expect(read.filter(k => !allowed.has(k))).toEqual([])
})

describe.each(FAMILIES)('%s', family => {
  it.each(['light', 'dark'])('draws a game (%s) and opens it', scheme => {
    const { text, url } = run(GAME, { widgetFamily: family, colorScheme: scheme })
    expect(url).toBe('vteam://event/g1')
    if (family === 'systemSmall') expect(text).toMatch(/6:30.*PM.*Sand 6s.*2 spots left/)
    if (family === 'systemMedium') expect(text).toMatch(/Your next game.*in 2 days.*Sand 6s.*Sat, Dec 12 · 6:30 PM.*10\/12 going/)
    if (family === 'accessoryCircular') expect(text).toContain('2d')
    if (family === 'accessoryRectangular') expect(text).toMatch(/Sat, Dec 12.*Sand 6s.*10\/12 going/)
  })

  it('with no game shows what is on and opens Events', () => {
    const { text, url } = run(NO_GAME, { widgetFamily: family, colorScheme: 'light' })
    expect(url).toBe('vteam://')
    if (family !== 'accessoryCircular') expect(text).toContain('3 games around Austin')
  })

  it('draws the empty state a fresh install shows', () => {
    expect(() => run(WIDGET_EMPTY_PROPS, { widgetFamily: family })).not.toThrow()
  })
})
