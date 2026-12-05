import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

// The installed app is checked on both phones with one set of Maestro flows (#493, Dec 4 2026):
// Android nightly since #361, iPhone from the store launch on. Both workflows run e2e/android/flows,
// and a flow that can only work on one platform says so with a tag the other run skips.
const ROOT = join(__dirname, '..')
const FLOWS = join(ROOT, 'e2e/android/flows')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

it('the Android and iPhone runs use the same flows', () => {
  expect(read('e2e/android/run.sh')).toMatch(/maestro .*test e2e\/android\/flows /)
  // iPhone runs the same files one at a time (each failure described as it happens).
  const ios = read('e2e/ios/run.sh')
  expect(ios).toMatch(/for FLOW in e2e\/android\/flows\/0\*\.yaml/)
  expect(ios).toMatch(/maestro .*test "\$FLOW" --exclude-tags android-only/)
})

it('a flow that uses an Android-only step is tagged android-only', () => {
  // Android's system back button and hardware keys have no iPhone counterpart.
  const androidOnly = /^\s*- (back|pressKey: (Back|Home))\b/m
  for (const f of readdirSync(FLOWS).filter(n => /^\d.*\.yaml$/.test(n))) {
    const src = readFileSync(join(FLOWS, f), 'utf8')
    if (androidOnly.test(src)) expect(`${f}: ${src.match(/^tags: \[(.*)\]/m)?.[1] ?? ''}`).toMatch(/android-only/)
  }
})
