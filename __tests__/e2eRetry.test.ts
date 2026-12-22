import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { isNetworkFlake, isServerStall, withNetworkRetry, withSetupRetry } from '../e2e/retry'

/**
 * Dec 21 2026: beta stalled and then refused a minute of requests with "current transaction is aborted".
 * Fixtures wait that out; what a test checks never does, or a real failure would be retried away.
 */
const ABORTED = new Error('Failed to insert e2e events: current transaction is aborted, commands ignored until end of transaction block')

beforeEach(() => { jest.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => { jest.restoreAllMocks() })

it('a fixture tries again after a stall, and gives up on anything else at once', async () => {
  const stalled = jest.fn().mockRejectedValueOnce(ABORTED).mockRejectedValueOnce(new Error('canceling statement due to statement timeout')).mockResolvedValue('seeded')
  await expect(withSetupRetry(stalled, { delayMs: 0 })).resolves.toBe('seeded')
  expect(stalled).toHaveBeenCalledTimes(3)
  const refused = jest.fn().mockRejectedValue(new Error('new row violates row-level security policy'))
  await expect(withSetupRetry(refused, { delayMs: 0 })).rejects.toThrow('row-level security')
  expect(refused).toHaveBeenCalledTimes(1)
})

it('the retry around what tests check still fails on a stall', async () => {
  const fn = jest.fn().mockRejectedValue(ABORTED)
  await expect(withNetworkRetry(fn, { delayMs: 0 })).rejects.toThrow('aborted')
  expect(fn).toHaveBeenCalledTimes(1)
  expect([isServerStall(ABORTED), isNetworkFlake(ABORTED)]).toEqual([true, false])
})

const specs = ['e2e', 'e2e/integration'].flatMap(d => readdirSync(join(__dirname, '..', d)).filter(f => f.endsWith('.ts')).map(f => `${d}/${f}`))
const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')

it('every fixture that seeds or cleans up games and clubs uses it, and none checks anything inside', () => {
  // Each label belongs to the nearest call above it.
  const calls = specs.filter(f => f !== 'e2e/retry.ts').flatMap(f => read(f).split(/(?=with(?:Network|Setup)Retry\()/).slice(1).flatMap(part => {
    const label = part.match(/\blabel: '([^']+)'/)?.[1]
    return label ? [{ f, label, setup: part.startsWith('withSetupRetry'), body: part.slice(0, part.indexOf(label)) }] : []
  }))
  expect(calls.map(c => c.label).sort()).toEqual(expect.arrayContaining(['seed events', 'clean events', 'seed club', 'clean club', 'seed club + tournament', 'seed weather events']))
  expect(calls.filter(c => c.setup && /\bexpect\(/.test(c.body)).map(c => `${c.f}: ${c.label}`)).toEqual([])
  expect(calls.filter(c => !c.setup && /^(seed|clean) /.test(c.label)).map(c => `${c.f}: ${c.label}`)).toEqual([])
})
