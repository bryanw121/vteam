import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native'
import { __resetQueryCache } from '../lib/query'
import { ReportSheet } from '../components/ReportSheet'
import { PriceSection } from '../components/host/DetailsSection'
import { REPORT_REASONS } from '../constants/reports'
import type { HostPayApi, HostPayLink, ReportSheetProps } from '../types'

/**
 * Characterization tests for two sheets that read or write their own data (refactor 11/12 part 2,
 * ideas/refactor-plan.md): Report a player and the host form's "What do players buy?" product
 * picker. What each sends, when it reads, what it does with a failure and what its controls hand
 * back, pinned before the data moves up out of the components. The move must keep every assertion
 * unchanged.
 */

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/sentry', () => ({ Sentry: { addBreadcrumb: jest.fn(), captureException: jest.fn() } }))
const mockToastError = jest.fn()
jest.mock('../lib/toast', () => ({ toast: { error: (...a: unknown[]) => mockToastError(...a), show: jest.fn() } }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'me', isGuest: false, loading: false }) }))

let mockCalls: string[] = []
let mockAnswers: Record<string, { data?: unknown; error?: { message: string; code?: string } | null }[]> = {}
const answer = (key: string) => (mockAnswers[key]?.length ?? 0) > 1 ? mockAnswers[key].shift()! : (mockAnswers[key]?.[0] ?? { data: null, error: null })
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const chain: Record<string, unknown> = {}
      for (const m of ['select', 'is', 'order', 'eq']) chain[m] = () => chain
      chain.then = (ok: (v: unknown) => unknown) => { mockCalls.push(table); return Promise.resolve(answer(table)).then(ok) }
      return chain
    },
    rpc: (name: string, args?: unknown) => {
      mockCalls.push(`${name}(${JSON.stringify(args)})`)
      return Promise.resolve(answer(name))
    },
    functions: {
      invoke: (name: string, opts: { body: unknown }) => {
        mockCalls.push(`${name}(${JSON.stringify(opts.body)})`)
        return Promise.resolve(answer(name))
      },
    },
  },
}))

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 0)) })
const sent = () => { const c = mockCalls; mockCalls = []; return c }

beforeEach(() => {
  __resetQueryCache()
  mockCalls = []
  mockAnswers = {}
  mockToastError.mockReset()
})
afterEach(cleanup)

// ── Report a player ──────────────────────────────────────────────────────────

/**
 * The sheet as the screens show it. Whatever the report hook in `hooks/useReportUser` hands a
 * screen for the sheet (once the sending moves out of the component) is passed in as the screens
 * pass it, so this harness and every assertion below stay the same across the move.
 */
function Report(props: Omit<ReportSheetProps, 'sendReport' | 'sending'>) {
  const mod = require('../hooks/useReportUser') as Record<string, unknown>
  const useSheet = mod.useReportSheet as undefined | (() => Record<string, unknown>)
  const extra = useSheet ? useSheet() : {}
  const Sheet = ReportSheet as React.ComponentType<Record<string, unknown>>
  return <Sheet {...props} {...extra} />
}

const target = { id: 'u-2', name: 'Ana Ruiz' }

describe('Report a player (#243)', () => {
  // The first render of a sheet loads React Native's lazy modules (Modal, Animated, …): ~0.5 s
  // locally under coverage, and past jest's 5 s on a busy CI runner, so the first test timed out
  // and the second read its leftovers (Dec 24 2026, the coverage run on #782 and #786). Pay it
  // once here, with its own time allowance, so each test times only what it checks.
  beforeAll(() => {
    render(<Report visible onDismiss={() => {}} target={target} kind="dm" />)
    cleanup()
  }, 30_000)

  it('needs a reason, then sends report_user with the context and trimmed details', async () => {
    mockAnswers.report_user = [{ data: 'r-1', error: null }]
    render(<Report visible onDismiss={jest.fn()} target={target} kind="dm" contextId="c-1" />)
    expect(screen.getByText('Report Ana Ruiz')).toBeTruthy()
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(sent()).toEqual([])
    fireEvent.press(screen.getByTestId('report-reason-harassment'))
    fireEvent.changeText(screen.getByTestId('report-details'), '  kept messaging after I said stop  ')
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(sent()).toEqual([
      'report_user({"p_target":"u-2","p_kind":"dm","p_context_id":"c-1","p_reason":"harassment","p_details":"kept messaging after I said stop"})',
    ])
    expect(screen.getByTestId('report-sent')).toBeTruthy()
    expect(screen.getByText('Report sent')).toBeTruthy()
    expect(screen.getByText(/won't know who reported them/)).toBeTruthy()
    expect(mockToastError).not.toHaveBeenCalled()
  })

  it('without a context sends null, and empty details are left out', async () => {
    mockAnswers.report_user = [{ data: 'r-1', error: null }]
    render(<Report visible onDismiss={jest.fn()} target={target} kind="profile" />)
    fireEvent.press(screen.getByTestId('report-reason-spam'))
    fireEvent.changeText(screen.getByTestId('report-details'), '   ')
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(sent()).toEqual(['report_user({"p_target":"u-2","p_kind":"profile","p_context_id":null,"p_reason":"spam"})'])
  })

  it('blocks too when asked, after the report is saved', async () => {
    mockAnswers.report_user = [{ data: 'r-1', error: null }]
    const order: string[] = []
    const onSilence = jest.fn(() => { order.push(`silence after ${mockCalls.length} call`) })
    render(<Report visible onDismiss={jest.fn()} target={target} kind="dm" offerSilence silenceByDefault onSilence={onSilence} />)
    expect(screen.getByText('Also block Ana')).toBeTruthy()
    fireEvent.press(screen.getByTestId(`report-reason-${REPORT_REASONS[0].key}`))
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(onSilence).toHaveBeenCalledTimes(1)
    expect(order).toEqual(['silence after 1 call'])
    expect(screen.getByTestId('report-sent')).toBeTruthy()
  })

  it('does not block when the switch is turned off, or when blocking is not offered', async () => {
    mockAnswers.report_user = [{ data: 'r-1', error: null }]
    const onSilence = jest.fn()
    render(<Report visible onDismiss={jest.fn()} target={target} kind="dm" offerSilence silenceByDefault onSilence={onSilence} />)
    fireEvent(screen.getByTestId('report-silence'), 'valueChange', false)
    fireEvent.press(screen.getByTestId('report-reason-spam'))
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(onSilence).not.toHaveBeenCalled()
    cleanup()
    render(<Report visible onDismiss={jest.fn()} target={target} kind="dm" silenceByDefault onSilence={onSilence} />)
    expect(screen.queryByTestId('report-silence')).toBeNull()
    fireEvent.press(screen.getByTestId('report-reason-spam'))
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(onSilence).not.toHaveBeenCalled()
  })

  it('a refused report toasts with Try again, stays open, and Try again sends the same report', async () => {
    mockAnswers.report_user = [{ data: null, error: { message: 'You already reported this.', code: 'P0001' } }, { data: 'r-2', error: null }]
    render(<Report visible onDismiss={jest.fn()} target={target} kind="club_post" contextId="p-9" />)
    fireEvent.press(screen.getByTestId('report-reason-spam'))
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(sent()).toHaveLength(1)
    expect(mockToastError).toHaveBeenCalledTimes(1)
    const [message, error, action] = mockToastError.mock.calls[0]
    expect(message).toBe("Couldn't send the report")
    expect((error as { message: string }).message).toBe('report failed') // useMutation answers undefined on failure, so the sheet throws its own error
    expect(action.label).toBe('Try again')
    expect(screen.queryByTestId('report-sent')).toBeNull()
    await act(async () => { action.onPress() })
    await settle()
    expect(sent()).toEqual(['report_user({"p_target":"u-2","p_kind":"club_post","p_context_id":"p-9","p_reason":"spam"})'])
    expect(screen.getByTestId('report-sent')).toBeTruthy()
  })

  it('a failed block after the report counts as a failed send (and does not show Report sent)', async () => {
    mockAnswers.report_user = [{ data: 'r-1', error: null }]
    const onSilence = jest.fn(async () => { throw new Error('block failed') })
    render(<Report visible onDismiss={jest.fn()} target={target} kind="dm" offerSilence silenceByDefault onSilence={onSilence} />)
    fireEvent.press(screen.getByTestId('report-reason-spam'))
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(mockToastError).toHaveBeenCalledTimes(1)
    expect(mockToastError.mock.calls[0][0]).toBe("Couldn't send the report")
    expect(screen.queryByTestId('report-sent')).toBeNull()
  })

  it('opening again starts over: no reason, no details, the default block, not sent', async () => {
    mockAnswers.report_user = [{ data: 'r-1', error: null }]
    const props = { onDismiss: jest.fn(), target, kind: 'dm' as const, offerSilence: true, silenceByDefault: false }
    const view = render(<Report visible {...props} />)
    fireEvent.press(screen.getByTestId('report-reason-spam'))
    fireEvent.changeText(screen.getByTestId('report-details'), 'x')
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(screen.getByTestId('report-sent')).toBeTruthy()
    view.rerender(<Report visible={false} {...props} />)
    view.rerender(<Report visible {...props} />)
    await settle()
    expect(screen.getByTestId('report-sheet')).toBeTruthy()
    expect(screen.getByTestId('report-details').props.value).toBe('')
    expect(screen.getByTestId('report-silence').props.value).toBe(false)
    sent()
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    expect(sent()).toEqual([])
  })

  it('Done closes the sheet', async () => {
    mockAnswers.report_user = [{ data: 'r-1', error: null }]
    const onDismiss = jest.fn()
    render(<Report visible onDismiss={onDismiss} target={target} kind="profile" />)
    fireEvent.press(screen.getByTestId('report-reason-other'))
    fireEvent.press(screen.getByTestId('report-send'))
    await settle()
    fireEvent.press(screen.getByText('Done'))
    expect(onDismiss).toHaveBeenCalled()
  })
})

// ── What do players buy? (host form) ─────────────────────────────────────────

const STORE_A = { id: 's-a', owner_id: 'me', club_id: null, name: 'Beach Club Shop', domain: 'a.example', last_synced_at: null, created_at: '2026-12-01T00:00:00Z', can_read_refunds: false }
const STORE_B = { ...STORE_A, id: 's-b', name: 'Indoor League Shop', domain: 'b.example', created_at: '2026-12-02T00:00:00Z' }
const PRODUCTS_A = [
  { id: 'p-drop', name: 'Drop-in', url: 'https://a.example/shop/drop-in', priceCents: 1200, variants: [] },
  { id: 'p-pass', name: 'Team pass', url: 'https://a.example/shop/team-pass', priceCents: 6000, variants: [] },
  { id: 'p-dates', name: 'Clinic', url: 'https://a.example/shop/clinic', priceCents: null, variants: [{ id: 'v-1', label: 'Jan 4', priceCents: 2000 }, { id: 'v-2', label: 'Jan 11', priceCents: null }] },
]
const PRODUCTS_B = [{ id: 'p-league', name: 'League night', url: 'https://b.example/shop/league', priceCents: 1500, variants: [] }]
const DROP_IN: HostPayLink = { storeId: 's-a', productId: 'p-drop', variantId: null, productUrl: 'https://a.example/shop/drop-in', productTitle: 'Drop-in', priceCents: 1200 }

function pay(over: Partial<HostPayApi> = {}): HostPayApi {
  return { mode: 'squarespace', setMode: jest.fn(), link: null, pick: jest.fn(), team: null, pickTeam: jest.fn(), setTeamSpots: jest.fn(), clearTeam: jest.fn(), ...over }
}
const form = { priceText: '', venmoHandle: '' } as unknown as React.ComponentProps<typeof PriceSection>['form']
function texts(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  const n = node as { type?: unknown; props?: { children?: unknown }; children?: unknown[] }
  if (n && n.type === 'Text') return [[n.children ?? []].flat(Infinity as 1).map(c => (typeof c === 'string' ? c : texts(c).join(''))).join('')]
  return (n?.children ?? []).flatMap(texts)
}
const options = () => screen.queryAllByTestId('pay-product-option').map(o => (o.props.accessibilityState?.selected ? '* ' : '') + texts(o).join(' | '))
const productReads = () => sent().filter(c => c.startsWith('squarespace-store'))

describe('What do players buy? (host form, #448)', () => {
  it('reads no products until the picker opens, then the first store only', async () => {
    mockAnswers.payment_stores = [{ data: [STORE_A, STORE_B], error: null }]
    mockAnswers['squarespace-store'] = [{ data: { products: PRODUCTS_A }, error: null }]
    render(<PriceSection form={form} setField={jest.fn()} pay={pay()} />)
    await settle()
    expect(sent()).toEqual(['payment_stores'])
    fireEvent.press(screen.getByTestId('event-pay-pick'))
    await settle()
    expect(productReads()).toEqual(['squarespace-store({"action":"products","storeId":"s-a"})'])
    expect(screen.getByText('What do players buy?')).toBeTruthy()
    expect(options()).toEqual(['Drop-in | $12', 'Team pass | $60', 'Clinic · Jan 4 | $20', 'Clinic · Jan 11 | –'])
  })

  it('a tapped store reads its own products; reopening keeps the tapped store and reads nothing new', async () => {
    mockAnswers.payment_stores = [{ data: [STORE_A, STORE_B], error: null }]
    mockAnswers['squarespace-store'] = [{ data: { products: PRODUCTS_A }, error: null }, { data: { products: PRODUCTS_B }, error: null }]
    render(<PriceSection form={form} setField={jest.fn()} pay={pay()} />)
    await settle()
    fireEvent.press(screen.getByTestId('event-pay-pick'))
    await settle()
    sent()
    fireEvent.press(screen.getByText('Indoor League Shop'))
    await settle()
    expect(productReads()).toEqual(['squarespace-store({"action":"products","storeId":"s-b"})'])
    expect(options()).toEqual(['League night | $15'])
    fireEvent.press(screen.getAllByTestId('pay-product-option')[0])
    await settle()
    expect(screen.queryByText('What do players buy?')).toBeNull()
    fireEvent.press(screen.getByTestId('event-pay-pick'))
    await settle()
    expect(productReads()).toEqual([])
    expect(options()).toEqual(['League night | $15'])
  })

  it('opens on the game’s linked store, marks the linked product, and a pick hands back the link and closes', async () => {
    mockAnswers.payment_stores = [{ data: [STORE_B, STORE_A], error: null }]
    mockAnswers['squarespace-store'] = [{ data: { products: PRODUCTS_A }, error: null }]
    const p = pay({ link: DROP_IN })
    render(<PriceSection form={form} setField={jest.fn()} pay={p} />)
    await settle()
    fireEvent.press(screen.getByTestId('event-pay-change'))
    await settle()
    expect(productReads()).toEqual(['squarespace-store({"action":"products","storeId":"s-a"})'])
    expect(options()[0]).toBe('* Drop-in | $12')
    fireEvent.press(screen.getAllByTestId('pay-product-option')[2])
    expect(p.pick).toHaveBeenCalledWith({ storeId: 's-a', productId: 'p-dates', variantId: 'v-1', productUrl: 'https://a.example/shop/clinic', productTitle: 'Clinic · Jan 4', priceCents: 2000 })
    await settle()
    expect(screen.queryByText('What do players buy?')).toBeNull()
  })

  it('a choice without a price can’t be picked', async () => {
    mockAnswers.payment_stores = [{ data: [STORE_A], error: null }]
    mockAnswers['squarespace-store'] = [{ data: { products: PRODUCTS_A }, error: null }]
    const p = pay()
    render(<PriceSection form={form} setField={jest.fn()} pay={p} />)
    await settle()
    fireEvent.press(screen.getByTestId('event-pay-pick'))
    await settle()
    fireEvent.press(screen.getAllByTestId('pay-product-option')[3])
    expect(p.pick).not.toHaveBeenCalled()
  })

  it('a pasted product link picks that product; any other link says so', async () => {
    mockAnswers.payment_stores = [{ data: [STORE_A], error: null }]
    mockAnswers['squarespace-store'] = [{ data: { products: PRODUCTS_A }, error: null }]
    const p = pay()
    render(<PriceSection form={form} setField={jest.fn()} pay={p} />)
    await settle()
    fireEvent.press(screen.getByTestId('event-pay-pick'))
    await settle()
    fireEvent.changeText(screen.getByTestId('pay-product-link'), 'https://elsewhere.example/shop/nope')
    fireEvent(screen.getByTestId('pay-product-link'), 'submitEditing')
    expect(screen.getByText("That link isn't a product in this store.")).toBeTruthy()
    fireEvent.changeText(screen.getByTestId('pay-product-link'), 'https://a.example/shop/team-pass/?ref=x')
    expect(screen.queryByText("That link isn't a product in this store.")).toBeNull()
    fireEvent(screen.getByTestId('pay-product-link'), 'submitEditing')
    expect(p.pick).toHaveBeenCalledWith(expect.objectContaining({ productId: 'p-pass', priceCents: 6000 }))
  })

  it('an empty store says so; a failed read says the same (pinned: ScreenState is ready once loading ends, so its error never shows)', async () => {
    mockAnswers.payment_stores = [{ data: [STORE_A, STORE_B], error: null }]
    mockAnswers['squarespace-store'] = [{ data: null, error: { message: '502' } }, { data: { products: [] }, error: null }]
    render(<PriceSection form={form} setField={jest.fn()} pay={pay()} />)
    await settle()
    fireEvent.press(screen.getByTestId('event-pay-pick'))
    await settle()
    expect(screen.queryByText("Couldn't load the products. Try again.")).toBeNull()
    expect(screen.getByText('No products in this store yet. Add one in Squarespace.')).toBeTruthy()
    sent()
    fireEvent.press(screen.getByText('Indoor League Shop'))
    await settle()
    expect(productReads()).toEqual(['squarespace-store({"action":"products","storeId":"s-b"})'])
    expect(screen.getByText('No products in this store yet. Add one in Squarespace.')).toBeTruthy()
  })

  it('the Team pass picker offers only the game’s store, never the game’s own product', async () => {
    mockAnswers.payment_stores = [{ data: [STORE_B, STORE_A], error: null }]
    mockAnswers['squarespace-store'] = [{ data: { products: PRODUCTS_A }, error: null }]
    const p = pay({ link: DROP_IN })
    render(<PriceSection form={form} setField={jest.fn()} pay={p} />)
    await settle()
    sent()
    fireEvent.press(screen.getByTestId('event-pay-team-add'))
    await settle()
    expect(productReads()).toEqual(['squarespace-store({"action":"products","storeId":"s-a"})'])
    expect(screen.getByText('What does a team buy?')).toBeTruthy()
    expect(screen.queryByText('Indoor League Shop')).toBeNull()
    expect(options()).toEqual(['Team pass | $60', 'Clinic · Jan 4 | $20', 'Clinic · Jan 11 | –'])
    fireEvent.press(screen.getAllByTestId('pay-product-option')[0])
    expect(p.pickTeam).toHaveBeenCalledWith({ storeId: 's-a', productId: 'p-pass', variantId: null, productUrl: 'https://a.example/shop/team-pass', productTitle: 'Team pass', priceCents: 6000 })
    expect(p.pick).not.toHaveBeenCalled()
  })
})
