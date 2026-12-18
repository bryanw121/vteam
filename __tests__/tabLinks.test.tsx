/**
 * On phones, a link or a button to Events, Clubs, Chat or Profile opens that tab (#737): it used to
 * leave the player on the tab they were on, and stack another copy of all four each time. Runs the
 * real layouts (`(app)`, `(tabs)`, `(main)`) under Expo Router with the screens stubbed.
 */
import React, { useState } from 'react'
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { View } from 'react-native'
import { router } from 'expo-router'
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library'
import { cleanup } from '@testing-library/react-native'
import { isTabAddress, openTab } from '../lib/openTab'
import { navigateBack } from '../lib/backNav'
import { VIEW } from '../utils/urlViews'

jest.mock('../lib/analytics', () => ({ noteScreen: jest.fn(), track: jest.fn() }))
jest.mock('../lib/staleBuild', () => ({ takeUpdateNotice: () => null }))
jest.mock('../hooks/useChatUnread', () => ({ useChatUnread: () => 0, ChatUnreadProvider: ({ children }: { children: React.ReactNode }) => children }))
jest.mock('../hooks/usePlayerSetupGate', () => ({ usePlayerSetupGate: () => {} }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', isGuest: false, loading: false }) }))
jest.mock('../contexts/tour', () => ({ TourProvider: ({ children }: { children: React.ReactNode }) => children, useTourShell: () => {}, useTourTarget: () => undefined }))
jest.mock('../components/nav/TopBar', () => ({ TopBar: () => null }))
jest.mock('../components/nav/LeftRailSlot', () => ({ LeftRailSlot: () => null }))
jest.mock('../components/PushAskSheetSlot', () => ({ PushAskSheetSlot: () => null }))
jest.mock('../components/AppBadgeSync', () => ({ AppBadgeSync: () => null }))
jest.mock('../components/ToastHost', () => ({ ToastHost: () => null }))
jest.mock('../components/ServerStatusBar', () => ({ ServerStatusBar: () => null }))
jest.mock('../components/BetaSiteBadge', () => ({ BetaSiteBadge: () => null }))
jest.mock('../app/(app)/(tabs)/(main)/index', () => ({ __esModule: true, default: () => null }))
jest.mock('../app/(app)/(tabs)/(main)/clubs', () => ({ __esModule: true, default: () => null }))
jest.mock('../app/(app)/(tabs)/(main)/chat', () => ({ __esModule: true, default: () => null }))
jest.mock('../app/(app)/(tabs)/(main)/profile/index', () => ({ __esModule: true, default: () => null }))
// The pager says which tab it shows; `mockPagers` counts the copies ever made.
const mockPagers = { made: 0 }
let mockFeedType: { value: string; set: (next: never) => void }
jest.mock('../components/Pager', () => ({ Pager: (p: { page: number }) => <MockPager page={p.page} /> }))

import AppLayout from '../app/(app)/_layout'
import TabsLayout from '../app/(app)/(tabs)/_layout'
import MainLayout from '../app/(app)/(tabs)/(main)/_layout'
import { useUrlParam } from '../hooks/useUrlParam'
import { clearTabViews } from '../utils/tabViews'
import { Stack } from 'expo-router'

const NAMES = ['Events', 'Clubs', 'Chat', 'Profile']
function MockPager({ page }: { page: number }) {
  const [value, set] = useUrlParam('type', VIEW.feed.type, { tab: 'events' })
  mockFeedType = { value, set: set as (next: never) => void }
  useState(() => { mockPagers.made++ })
  return <View testID="pager" accessibilityLabel={NAMES[page]} />
}

const Blank = () => <View />
async function open(initialUrl: string) {
  renderRouter({
    _layout: () => <Stack />,
    '(app)/_layout': AppLayout,
    '(app)/(tabs)/_layout': TabsLayout,
    '(app)/(tabs)/(main)/_layout': MainLayout,
    '(app)/(tabs)/(main)/index': Blank,
    '(app)/(tabs)/(main)/clubs': Blank,
    '(app)/(tabs)/(main)/chat': Blank,
    '(app)/(tabs)/(main)/profile/index': Blank,
    '(app)/(tabs)/settings/history': Blank,
    '(app)/event/[id]': Blank,
    '(auth)/_layout': () => <Stack />,
    '(auth)/login': Blank,
  }, { initialUrl })
  await act(async () => {})
}
const tabsShown = () => screen.queryAllByTestId('pager', { includeHiddenElements: true }).map(p => p.props.accessibilityLabel as string)
/** A link from outside the app arrives as a push. */
const link = (to: string) => act(async () => { router.push(to as never) })
const button = (to: string, how: 'push' | 'replace' = 'push') => act(async () => { openTab(router, to as never, how) })
const press = (tab: string) => act(async () => { fireEvent.press(screen.getByTestId(`tab-${tab}`, { includeHiddenElements: true })) })
const path = () => (screen as unknown as { getPathname: () => string }).getPathname()

const PATHS = { events: '/', clubs: '/clubs', chat: '/chat', profile: '/profile' } as const
const CASES = (Object.keys(PATHS) as (keyof typeof PATHS)[]).map((key, i) => ({ key, to: PATHS[key], name: NAMES[i] }))

beforeEach(() => {
  mockPagers.made = 0
  clearTabViews()
  jest.spyOn(console, 'warn').mockImplementation(() => {}) // routes the layouts name that this test doesn't define
})
afterEach(() => jest.restoreAllMocks())

describe('a link or a button opens the tab it names (phones)', () => {
  it.each(CASES)('$key: opened cold', async ({ to, name }) => {
    await open(to)
    expect(tabsShown()).toEqual([name])
  })

  it.each(CASES)('$key: from every other tab, by link and by button, with one copy of the tabs', async ({ key, to, name }) => {
    for (const from of CASES.filter(c => c.key !== key)) {
      for (const go of [link, button]) {
        await open(from.to)
        mockPagers.made = 0
        await go(to)
        expect([from.key, tabsShown(), path()]).toEqual([from.key, [name], to])
        expect(mockPagers.made).toBe(0)
        cleanup()
      }
    }
  })

  it.each(CASES)('$key: from a settings page, a game and sign-in', async ({ to, name }) => {
    for (const over of ['/settings/history', '/event/e1', '/login']) {
      for (const go of [link, button, (t: string) => button(t, 'replace')]) {
        if (over === '/login' && go === link) continue // a link over the sign-in page: the app's own gate decides
        await open('/clubs')
        await link(over)
        mockPagers.made = 0
        await go(to)
        expect([over, tabsShown(), path()]).toEqual([over, [name], to])
        expect(mockPagers.made).toBe(0)
        cleanup()
      }
    }
  })

  it('a button closes what was open over the tabs', async () => {
    await open('/profile')
    await link('/settings/history')
    await button('/')
    expect(router.canGoBack()).toBe(false)
  })

  it('the same link works again after the player changed tab', async () => {
    await open('/')
    await link('/clubs')
    await press('events')
    expect([tabsShown(), path()]).toEqual([['Events'], '/'])
    await link('/clubs')
    expect(tabsShown()).toEqual(['Clubs'])
    expect(mockPagers.made).toBe(1)
  })

  it('a tab press from a settings page closes it and shows that tab, the same copy', async () => {
    await open('/profile')
    await link('/settings/history')
    await press('chat')
    expect([tabsShown(), path(), router.canGoBack()]).toEqual([['Chat'], '/chat', false])
    expect(mockPagers.made).toBe(1)
  })

  it('Back from a screen opened over a tab returns to that tab', async () => {
    await open('/')
    await press('clubs')
    await link('/event/e1')
    await act(async () => { navigateBack(router as never, '/' as never) })
    expect([tabsShown(), path()]).toEqual([['Clubs'], '/clubs'])
  })

  it('the app\'s own start is Events', async () => {
    await open('/profile')
    await button('/(app)', 'replace')
    expect([tabsShown(), path()]).toEqual([['Events'], '/'])
  })
})

describe('a tab keeps its filters (phones)', () => {
  it('through tab presses, links and buttons that say nothing about them; a link with filters sets them', async () => {
    await open('/')
    await act(async () => { mockFeedType.set('tournament' as never) })
    await press('clubs')
    await press('events')
    expect(mockFeedType.value).toBe('tournament')
    await link('/chat')
    await link('/')
    expect(mockFeedType.value).toBe('tournament')
    await link('/settings/history')
    await button('/')
    expect(mockFeedType.value).toBe('tournament')
    await link('/?surface=sand')
    expect(mockFeedType.value).toBe(VIEW.feed.type.parse(undefined))
    await link('/?type=tournament')
    expect(mockFeedType.value).toBe('tournament')
  })
})

describe('openTab', () => {
  it('knows a tab address from any other', () => {
    expect(['/', '/?type=tournament', '/clubs', '/clubs?q=a', '/chat', '/profile?edit=1', '/(app)'].every(isTabAddress)).toBe(true)
    expect(['/chat/c1', '/profile/u1', '/settings/history', '/event/e1', '/search'].some(isTabAddress)).toBe(false)
  })

  it('leaves every other address to push and replace', () => {
    const r = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() }
    openTab(r, '/event/e1' as never, 'push')
    openTab(r, '/login' as never, 'replace')
    expect([r.push.mock.calls, r.replace.mock.calls, r.dismissTo.mock.calls]).toEqual([[['/event/e1']], [['/login']], []])
  })

  it('guard: nothing pushes or replaces to a tab directly', () => {
    const root = join(__dirname, '..')
    const files = (dir: string): string[] => readdirSync(dir).flatMap(n => {
      const p = join(dir, n)
      return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []
    })
    // A tab builder, or a path known only at run time that may be a tab.
    const DIRECT = /router\.(push|replace)\((?:[^()\n]|\([^()\n]*\))*(routes\.(events|clubs|chat|profile|app)\(|toRoute\((path|target|take))/
    const bad = ['app', 'components', 'hooks', 'contexts', 'lib'].flatMap(d => files(join(root, d)))
      .flatMap(p => readFileSync(p, 'utf8').split('\n').filter(l => DIRECT.test(l)).map(l => `${p.slice(root.length + 1)}: ${l.trim()}`))
    expect(bad).toEqual([])
    expect(DIRECT.test("router.push(x ? routes.events() : routes.host())")).toBe(true)
    expect(DIRECT.test('router.push(toRoute(path))')).toBe(true)
  })
})
