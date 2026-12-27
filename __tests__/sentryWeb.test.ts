/**
 * lib/sentry.web.ts: the web stand-in that loads the Sentry SDK after first
 * paint. Calls made before it loads are queued and replayed; without a DSN
 * nothing loads.
 */

const mockSdk = {
  init: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
  setUser: jest.fn(),
}

type Listener = (e: unknown) => void
let listeners: Record<string, Listener[]>
let idle: Array<() => void>

function stubBrowser() {
  listeners = {}
  idle = []
  const g = globalThis as Record<string, unknown>
  g.window = {
    addEventListener: (type: string, fn: Listener) => { (listeners[type] ??= []).push(fn) },
    removeEventListener: (type: string, fn: Listener) => {
      listeners[type] = (listeners[type] ?? []).filter(f => f !== fn)
    },
    requestIdleCallback: (fn: () => void) => { idle.push(fn) },
  }
  g.document = { readyState: 'complete' }
}

function loadModule(dsn: string | undefined): typeof import('../lib/sentry.web') {
  if (dsn) process.env.EXPO_PUBLIC_SENTRY_DSN = dsn
  else delete process.env.EXPO_PUBLIC_SENTRY_DSN
  let mod!: typeof import('../lib/sentry.web')
  jest.isolateModules(() => { mod = require('../lib/sentry.web') })
  mod.__setSdkImporter(async () => mockSdk as unknown as typeof import('@sentry/react-native'))
  return mod
}

async function flushIdleAndImport() {
  idle.splice(0).forEach(fn => fn())
  // Let the dynamic import and init settle.
  for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0))
}

const realWindow = (globalThis as Record<string, unknown>).window
const realDocument = (globalThis as Record<string, unknown>).document

beforeEach(() => {
  jest.clearAllMocks()
  stubBrowser()
})

afterAll(() => {
  const g = globalThis as Record<string, unknown>
  g.window = realWindow
  g.document = realDocument
  delete process.env.EXPO_PUBLIC_SENTRY_DSN
})

test('without a DSN nothing loads and calls are no-ops', async () => {
  const { initSentry, Sentry } = loadModule(undefined)
  initSentry()
  Sentry.captureException(new Error('x'))
  await flushIdleAndImport()
  expect(idle).toHaveLength(0)
  expect(mockSdk.init).not.toHaveBeenCalled()
  expect(mockSdk.captureException).not.toHaveBeenCalled()
})

test('queues calls until the SDK loads, then replays them in order', async () => {
  const { initSentry, Sentry } = loadModule('https://key@example.ingest.sentry.io/1')
  initSentry()
  const err = new Error('before load')
  Sentry.setUser({ id: 'u1' })
  Sentry.captureException(err, { extra: { a: 1 } })
  expect(mockSdk.captureException).not.toHaveBeenCalled()

  await flushIdleAndImport()

  expect(mockSdk.init).toHaveBeenCalledWith(expect.objectContaining({ tunnel: '/api/tunnel', integrations: [] }))
  expect(mockSdk.setUser).toHaveBeenCalledWith({ id: 'u1' })
  expect(mockSdk.captureException).toHaveBeenCalledWith(err, { extra: { a: 1 } })

  // After loading, calls go straight through.
  Sentry.addBreadcrumb({ message: 'later' })
  expect(mockSdk.addBreadcrumb).toHaveBeenCalledWith({ message: 'later' })
})

test('errors thrown before the SDK loads are reported once it does', async () => {
  const { initSentry } = loadModule('https://key@example.ingest.sentry.io/1')
  initSentry()
  const boom = new Error('early')
  listeners.error.forEach(fn => fn({ error: boom, message: 'early' }))
  await flushIdleAndImport()
  expect(mockSdk.captureException).toHaveBeenCalledWith(boom)
  // The SDK's own handlers take over: the temporary listener is gone.
  expect(listeners.error).toHaveLength(0)
})

test('wrap returns the component unchanged', () => {
  const { Sentry } = loadModule(undefined)
  const C = () => null
  expect(Sentry.wrap(C)).toBe(C)
})

describe('crawlers (#785)', () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const asAgent = (userAgent: string, webdriver?: boolean) => Object.defineProperty(globalThis, 'navigator', { value: { userAgent, webdriver }, configurable: true })
  afterEach(() => { if (desc) Object.defineProperty(globalThis, 'navigator', desc); else delete (globalThis as Record<string, unknown>).navigator })

  test.each([
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.7100.40 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.7100.40 Mobile Safari/537.36 (compatible; GoogleOther)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
  ])('a crawler loads no SDK, listens to nothing and sends nothing: %s', async ua => {
    asAgent(ua)
    const { initSentry, Sentry } = loadModule('https://key@example.ingest.sentry.io/1')
    initSentry()
    Sentry.captureException(new Error('x'))
    await flushIdleAndImport()
    expect(idle).toHaveLength(0)
    expect(listeners.error ?? []).toHaveLength(0)
    expect(mockSdk.init).not.toHaveBeenCalled()
    expect(mockSdk.captureException).not.toHaveBeenCalled()
  })

  test('an automated browser with a person\'s user agent loads and sends nothing (VCLUB-W, VCLUB-X)', async () => {
    asAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', true)
    const { initSentry, Sentry } = loadModule('https://key@example.ingest.sentry.io/1')
    initSentry()
    Sentry.captureException(new Error('x'))
    await flushIdleAndImport()
    expect(idle).toHaveLength(0)
    expect(listeners.error ?? []).toHaveLength(0)
    expect(mockSdk.init).not.toHaveBeenCalled()
    expect(mockSdk.captureException).not.toHaveBeenCalled()
  })

  // A real browser answers false; an old one has no such property.
  test.each([false, undefined])('a person on current Chrome still reports (webdriver %s)', async webdriver => {
    asAgent('Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.7100.40 Mobile Safari/537.36', webdriver)
    const { initSentry, Sentry } = loadModule('https://key@example.ingest.sentry.io/1')
    initSentry()
    const err = new Error('person')
    Sentry.captureException(err)
    await flushIdleAndImport()
    expect(mockSdk.captureException).toHaveBeenCalledWith(err, undefined)
  })
})
