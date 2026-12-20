import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import yaml from 'js-yaml'

// #723, Dec 19 2026: the Safari check tries twice, and its job was cut off at 40 minutes halfway
// through the second try. GitHub calls that "cancelled", so the run never said what went wrong.
// A job that tries again needs room for every try, and every try needs a limit of its own.
const DIR = join(__dirname, '..', '.github/workflows')
type Step = { name?: string; if?: string; 'continue-on-error'?: unknown; 'timeout-minutes'?: number }
type Job = { 'runs-on'?: string; 'timeout-minutes'?: number; steps?: Step[] }

const jobs = readdirSync(DIR).filter(f => f.endsWith('.yml')).flatMap(f => {
  const doc = yaml.load(readFileSync(join(DIR, f), 'utf8')) as { jobs?: Record<string, Job> }
  return Object.entries(doc.jobs ?? {}).map(([name, job]) => ({ name: `${f} ${name}`, job }))
})

it('reads the workflows', () => {
  expect(jobs.length).toBeGreaterThan(20)
})

it('a job\'s limit is longer than the limits of its steps together', () => {
  const tooShort = jobs.flatMap(({ name, job }) => {
    const steps = (job.steps ?? []).reduce((sum, s) => sum + (s['timeout-minutes'] ?? 0), 0)
    const limit = job['timeout-minutes'] ?? 360 // GitHub's own default
    return steps >= limit ? [`${name}: steps may take ${steps} min, the job ends at ${limit}`] : []
  })
  expect(tooShort).toEqual([])
})

it('the Safari check gives each try a limit, with time left for the setup before them', () => {
  const { job } = jobs.find(j => j.name === 'mobile-browsers.yml ios')!
  const tries = job.steps!.filter(s => /^Pull-to-refresh/.test(s.name ?? ''))
  expect(tries).toHaveLength(2)
  const total = tries.reduce((sum, s) => sum + (s['timeout-minutes'] ?? Infinity), 0)
  // The setup took 8.5 minutes on Dec 19.
  expect(job['timeout-minutes']! - total).toBeGreaterThanOrEqual(12)
})
