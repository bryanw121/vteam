import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'
import { widgetSnapshot } from '../utils/widgetData'

/**
 * Dec 14 2026: iPhone build 23 crashed on every open. widgets/NextGame called createWidget with
 * `next: null` when it loaded, the native side threw "Cannot cast null to non-optional 'Any'",
 * and the Events screen (which imports the widget) never drew. These tests fake that native
 * rule: a null anywhere sent to it throws, just as on a phone.
 */
function hasNull(value: unknown): boolean {
  if (value === null) return true
  if (Array.isArray(value)) return value.some(hasNull)
  if (value && typeof value === 'object') return Object.values(value).some(hasNull)
  return false
}

const sent: unknown[] = []

function mockNative(opts: { failToLoad?: boolean } = {}) {
  jest.doMock('expo-widgets', () => ({
    createWidget: (_name: string, _layout: unknown, initialProps: unknown) => {
      if (opts.failToLoad) throw new Error('native module missing')
      if (hasNull(initialProps)) throw new Error("Cannot cast null to non-optional 'Any'")
      return {
        updateSnapshot: (props: unknown) => {
          if (hasNull(props)) throw new Error("Cannot cast null to non-optional 'Any'")
          sent.push(props)
        },
        updateTimeline: (entries: { props: unknown }[]) => {
          if (entries.some(e => hasNull(e.props))) throw new Error("Cannot cast null to non-optional 'Any'")
          sent.push(...entries.map(e => e.props))
        },
      }
    },
  }))
  jest.doMock('@expo/ui/swift-ui', () => ({}))
  jest.doMock('@expo/ui/swift-ui/modifiers', () => ({}))
}

const load = () => require('../lib/homeWidget.ios').homeWidget as { updateSnapshot: (p: unknown) => void } | null

describe('home screen widget never takes the app down', () => {
  beforeEach(() => {
    jest.resetModules()
    sent.length = 0
  })

  it('loads with starting content the native side accepts', () => {
    mockNative()
    jest.isolateModules(() => {
      expect(load()).not.toBeNull()
    })
  })

  it('sends no null when there is no next game', () => {
    mockNative()
    jest.isolateModules(() => {
      const widget = load()!
      widget.updateSnapshot(widgetSnapshot([], [], Date.now()))
      widget.updateSnapshot({ next: null, nearby: [null], nearbyCount: 0, findUrl: 'vteam:///' })
      ;(widget as unknown as { updateTimeline: (e: unknown[]) => void }).updateTimeline([{ date: new Date(), props: { next: null, nearby: [], nearbyCount: 0, findUrl: 'vteam:///' } }])
    })
    expect(sent).toHaveLength(3)
    expect(sent.some(hasNull)).toBe(false)
  })

  it('runs without the widget when it fails to load', () => {
    mockNative({ failToLoad: true })
    jest.isolateModules(() => {
      expect(load()).toBeNull()
    })
  })

  it('only lib/homeWidget.ios.ts (the safe loader) imports a widget module', () => {
    const root = join(__dirname, '..')
    const skip = new Set(['node_modules', '.git', 'dist', 'dist-mock', 'ios', 'android', '__tests__', '.expo'])
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (skip.has(name)) continue
        const p = join(dir, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.(ts|tsx)$/.test(name)) files.push(p)
      }
    }
    for (const dir of ['app', 'components', 'hooks', 'lib', 'utils', 'widgets']) walk(join(root, dir))
    const importers = files
      .filter(f => /from ['"][./]*widgets\/|require\(['"][./]*widgets\//.test(readFileSync(f, 'utf8')))
      .map(f => relative(root, f))
    expect(importers).toEqual(['lib/homeWidget.ios.ts'])

  })
})
