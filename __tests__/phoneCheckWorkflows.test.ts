import { readFileSync, readdirSync } from 'fs'
import { join, resolve } from 'path'

// #723 (Dec 15 2026): four phone checks had been red for a week for reasons a test could have seen.
const ROOT = resolve(__dirname, '..')
const DIR = join(ROOT, '.github', 'workflows')
const workflows = readdirSync(DIR).filter(f => /\.ya?ml$/.test(f)).map(f => ({ f, y: readFileSync(join(DIR, f), 'utf8') }))
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

/** A workflow's jobs as text blocks (two-space keys under `jobs:`). */
const jobs = (y: string) => y.slice(y.search(/^jobs:/m)).split(/^ {2}(?=[\w-]+:\s*$)/m).slice(1)

/** Scripts that run the Expo CLI themselves. */
const EAS_SCRIPTS = readdirSync(join(ROOT, 'scripts')).filter(f => /\.mjs$/.test(f) && !/\.test\.mjs$/.test(f))
  .filter(f => /(execFileSync|execFile|spawnSync|spawn|run)\(\s*(['"]npx['"],\s*\[)?['"]eas['"]/.test(read(`scripts/${f}`)))

it('a job that runs eas installs the packages first: eas loads app.json\'s plugins', () => {
  expect(EAS_SCRIPTS).toContain('eas-watch.mjs')
  const bad: string[] = []
  let seen = 0
  for (const { f, y } of workflows) {
    for (const job of jobs(y)) {
      const lines = job.split('\n').filter(l => !l.trim().startsWith('#'))
      const eas = lines.findIndex(l => /(^|\s|npx )eas (build|submit|update|workflow|env|credentials)/.test(l) || EAS_SCRIPTS.some(s => l.includes(`scripts/${s}`)))
      if (eas < 0) continue
      seen++
      const install = lines.findIndex(l => /npm ci/.test(l))
      if (install < 0 || install > eas) bad.push(f)
    }
  }
  expect(seen).toBeGreaterThan(0)
  expect(bad).toEqual([])
})

it('Maestro is installed one way, so a version can be held in one place', () => {
  expect(workflows.filter(w => w.y.includes('get.maestro.mobile.dev')).map(w => w.f)).toEqual([])
})

it('both phone apps tell a crash from the environment before anything else', () => {
  for (const script of ['e2e/ios/run.sh', 'e2e/android/run.sh']) {
    const s = read(script)
    const warmup = s.slice(s.indexOf('_warmup.yaml'))
    expect(warmup.indexOf('fail crash')).toBeGreaterThan(0)
    expect(warmup.indexOf('fail crash')).toBeLessThan(warmup.indexOf('fail environment'))
  }
  expect(read('e2e/ios/shots.sh')).toContain('e2e/mobile/crash.mjs')
  for (const f of ['ios-app.yml', 'android-app.yml']) expect(read(`.github/workflows/${f}`)).toContain('e2e/mobile/flows-verdict.mjs')
})

it('there is one copy of the sign-in steps', () => {
  for (const f of ['e2e/ios/sign-in.yaml', 'e2e/android/flows/04-sign-in.yaml']) {
    expect(read(f)).toContain('_sign-in.yaml')
    expect(read(f)).not.toContain('login-password')
  }
})
