import React from 'react'
import { Share, StyleSheet, View } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { DeleteEventDialog } from '../components/event/DeleteEventDialog'
import { EventFooter } from '../components/event/EventFooter'
import { EventHero } from '../components/event/EventHero'
import { gameRemoval } from '../hooks/event/rules'
import { EventHeaderActions } from '../components/event/EventHeaderActions'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 34, left: 0, right: 0 }),
}))

const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) ?? {}

type Box = { width?: number; height?: number; minHeight?: number; padding?: number }

/**
 * The tap target a control offers: its own size, or, for a touchable that wraps the drawn
 * control (#386: IconButton, Chip), the drawn child's size plus the touchable's padding.
 */
function target(testID: string) {
  const el = screen.getByTestId(testID)
  const s = flat(el) as Box
  if (s.height !== undefined || s.minHeight !== undefined) return { height: s.height ?? s.minHeight ?? 0, width: s.width }
  const c = flat(el.children[0] as never) as Box
  const pad = 2 * (s.padding ?? 0)
  return { height: (c.height ?? c.minHeight ?? 0) + pad, width: c.width === undefined ? undefined : c.width + pad }
}

function renderHeader(over: Partial<React.ComponentProps<typeof EventHeaderActions>> = {}) {
  const props = {
    eventId: 'e1',
    title: 'Open Play',
    canManage: true,
    removal: 'delete' as const,
    deleting: false,
    onBack: jest.fn(),
    onEdit: jest.fn(),
    onDelete: jest.fn(),
    ...over,
  }
  render(<EventHeaderActions {...props} />)
  return props
}

describe('event header controls are >=44pt targets (#39)', () => {
  it('back and the overflow are 44pt square', () => {
    renderHeader()
    expect(target('event-back-button')).toEqual({ height: 44, width: 44 })
    expect(target('event-more-button')).toEqual({ height: 44, width: 44 })
  })

  it('Share and Edit are labelled buttons at least 44pt tall', () => {
    renderHeader()
    expect(target('event-share-button').height).toBeGreaterThanOrEqual(44)
    expect(target('event-edit-button').height).toBeGreaterThanOrEqual(44)
    expect(screen.getByText('Share')).toBeTruthy()
    expect(screen.getByText('Edit')).toBeTruthy()
  })

  it('every control has an accessibility label', () => {
    renderHeader()
    for (const label of ['Go back', 'Share this game', 'Edit this game', 'More game actions']) {
      expect(screen.getByLabelText(label)).toBeTruthy()
    }
  })

  it('keeps the target size while deleting (spinner in the overflow)', () => {
    renderHeader({ deleting: true })
    expect(target('event-more-button')).toEqual({ height: 44, width: 44 })
  })
})

describe('event header actions', () => {
  it('shows Share to everyone but Edit and the overflow only to hosts', () => {
    renderHeader({ canManage: false })
    expect(screen.getByText('Share')).toBeTruthy()
    expect(screen.queryByTestId('event-edit-button')).toBeNull()
    expect(screen.queryByTestId('event-more-button')).toBeNull()
  })

  it('Edit and back fire their callbacks', () => {
    const props = renderHeader()
    fireEvent.press(screen.getByTestId('event-edit-button'))
    fireEvent.press(screen.getByTestId('event-back-button'))
    expect(props.onEdit).toHaveBeenCalledTimes(1)
    expect(props.onBack).toHaveBeenCalledTimes(1)
  })

  it('Delete lives in the overflow and only asks for confirmation', () => {
    jest.useFakeTimers()
    const measure = jest
      .spyOn(View.prototype as unknown as { measureInWindow: (cb: (...n: number[]) => void) => void }, 'measureInWindow')
      .mockImplementation(cb => cb(300, 40, 44, 44))
    try {
      const onManageCohosts = jest.fn()
      const props = renderHeader({ onManageCohosts })
      expect(screen.queryByText('Delete game')).toBeNull()
      fireEvent.press(screen.getByTestId('event-more-button'))
      expect(screen.getByText('Manage co-hosts')).toBeTruthy()
      fireEvent.press(screen.getByText('Delete game'))
      act(() => { jest.runAllTimers() })
      expect(props.onDelete).toHaveBeenCalledTimes(1)
    } finally {
      measure.mockRestore()
      jest.useRealTimers()
    }
  })
})

describe('calling a game off (Dec 21 2026)', () => {
  const game = { cancelled: false, startsAtMs: 1000, userId: 'me', hostId: 'me', playerIds: ['me'], guestAdders: ['me'], cohostIds: [] as string[] }

  it('is Cancel with others on it, Delete with nobody, neither once it has started or is cancelled', () => {
    expect(gameRemoval(game, 0)).toBe('delete')
    expect(gameRemoval(game, 2000)).toBe('delete')
    for (const other of [{ playerIds: ['me', 'amy'] }, { guestAdders: ['amy'] }, { cohostIds: ['amy'] }]) {
      expect(gameRemoval({ ...game, ...other }, 0)).toBe('cancel')
      expect(gameRemoval({ ...game, ...other }, 2000)).toBeNull()
    }
    expect(gameRemoval({ ...game, cancelled: true }, 0)).toBeNull()
    // A co-host: only the host may cancel.
    expect(gameRemoval({ ...game, hostId: 'amy', cohostIds: ['me'] }, 0)).toBeNull()
  })

  it('the ⋯ button goes when there is nothing in it', () => {
    renderHeader({ removal: null })
    expect(screen.queryByTestId('event-more-button')).toBeNull()
    expect(screen.getByTestId('event-edit-button')).toBeTruthy()
  })

  it('the confirm says what the server does, and "Keep it" backs out', () => {
    const onCancel = jest.fn()
    const dialog = (over: Partial<React.ComponentProps<typeof DeleteEventDialog>>) => (
      <DeleteEventDialog visible removal="cancel" paidOnline={false} tournament={false} onCancel={onCancel} onConfirm={jest.fn()} {...over} />
    )
    const view = render(dialog({}))
    expect(screen.getByText('Cancel this game?')).toBeTruthy()
    expect(screen.getByText('Players will be told.')).toBeTruthy()
    view.rerender(dialog({ paidOnline: true }))
    expect(screen.getByText(/open play credit/)).toBeTruthy()
    view.rerender(dialog({ paidOnline: true, tournament: true }))
    expect(screen.getByText(/refund requests/)).toBeTruthy()
    view.rerender(dialog({ removal: 'delete', paidOnline: true }))
    expect(screen.getByText('Delete this game?')).toBeTruthy()
    expect(screen.queryByText(/told/)).toBeNull()
    fireEvent.press(screen.getByText('Keep it'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('a cancelled game says so and offers nothing to join, before or after its time', () => {
    const event = { id: 'e1', title: 'Sand', event_date: '2026-12-30T18:00:00', cancelled_at: '2026-12-21T00:00:00Z', event_tags: [] } as never
    render(<EventHero event={event} />)
    expect(screen.getByTestId('event-cancelled-chip')).toBeTruthy()
    for (const over of [false, true]) {
      const view = render(<EventFooter {...({ event, over, onHeightChange: () => {}, bottomInset: 0, docScrollActive: false } as unknown as React.ComponentProps<typeof EventFooter>)} />)
      expect(view.getByTestId('cancelled-footer')).toBeTruthy()
      expect(view.queryByRole('button')).toBeNull()
      view.unmount()
    }
  })
})

describe('Share sends an https link (#130)', () => {
  it('native share sheet: title + Central time + https link, never vteam://', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined })
    try {
      renderHeader({ eventId: 'abc-123', title: 'Sand Doubles', eventDate: '2026-10-31T21:00:00' })
      await act(async () => { fireEvent.press(screen.getByTestId('event-share-button')) })
      expect(share).toHaveBeenCalledTimes(1)
      const content = share.mock.calls[0][0] as { message: string; url?: string }
      const sent = `${content.message} ${content.url ?? ''}`
      expect(sent).toContain('https://vteamvolleyball.com/event/abc-123')
      expect(sent).not.toContain('vteam://')
      expect(content.message).toContain('"Sand Doubles" · Sat, Oct 31, 4:00 PM on VTeam')
      // The link is sent once: as `url` on iOS, in the text elsewhere.
      expect(sent.match(/https:\/\//g)).toHaveLength(1)
    } finally {
      share.mockRestore()
    }
  })

  it('no longer builds links with expo-linking', () => {
    const src = readFileSync(resolve(__dirname, '../components/event/EventHeaderActions.tsx'), 'utf8')
    expect(src).not.toMatch(/createURL|window\.location\.href/)
    expect(src).toMatch(/shareUrl\(routes\.event\(eventId[,)]/)
  })
})

describe('guards against reintroducing sub-44pt header controls', () => {
  const src = readFileSync(resolve(__dirname, '../components/event/EventHeaderActions.tsx'), 'utf8')

  it('has no 36pt button left in the event header', () => {
    expect(src).not.toMatch(/width:\s*36/)
    expect(src).not.toMatch(/height:\s*36/)
  })

  it('builds on the ui primitives rather than raw Pressables', () => {
    expect(src).toMatch(/<IconButton[\s\S]*?size=\{44\}/)
    expect(src).toMatch(/<Button[\s\S]*?label="Share"[\s\S]*?size="touch"/)
    expect(src).toMatch(/<Button[\s\S]*?label="Edit"[\s\S]*?size="touch"/)
  })

  it('the event page still confirms before deleting', () => {
    const page = readFileSync(resolve(__dirname, '../components/event/EventDetailScreen.tsx'), 'utf8')
    const dialogs = readFileSync(resolve(__dirname, '../components/event/EventDialogs.tsx'), 'utf8')
    expect(page).toMatch(/onDelete=\{\(\) => setDialog\(\{ kind: 'delete' \}\)\}/)
    expect(dialogs).toMatch(/<DeleteEventDialog\s+visible=\{p\.dialog\?\.kind === 'delete'\}/)
    expect(dialogs).toMatch(/onConfirm=\{\(\) => \{ p\.onCloseDialog\(\); p\.onConfirmDelete\(\) \}\}/)
  })
})
