import { readFileSync, readdirSync } from 'fs'
import { join, resolve } from 'path'

// Dec 5 2026: the iPhone screenshot job (#519) built on macos-15 with Xcode 26.0-26.2, which can't
// compile expo-modules-jsi (Swift's data-race check), while the iPhone flows job (#498) had already
// moved to macos-26 and Xcode 26.6. Every workflow that runs xcodebuild uses the same runner and
// the same Xcode list, so a fix found in one reaches the others.
const DIR = resolve(__dirname, '..', '.github', 'workflows')
const ios = readdirSync(DIR)
  .filter(f => /\.ya?ml$/.test(f))
  .map(f => ({ f, y: readFileSync(join(DIR, f), 'utf8') }))
  .filter(({ y }) => /xcodebuild\s+-workspace/.test(y))

it('finds the iOS workflows', () => {
  expect(ios.map(w => w.f)).toEqual(expect.arrayContaining(['ios-app.yml']))
})

it('every iOS workflow uses one runner and one Xcode list', () => {
  const pick = (y: string) => ({
    runner: (y.match(/runs-on:\s*(macos-[\w.]+)/) ?? [])[1],
    xcodes: (y.match(/XCODES:\s*'([^']+)'/) ?? [])[1],
  })
  const want = pick(ios.find(w => w.f === 'ios-app.yml')!.y)
  expect(want.runner).toBeTruthy()
  expect(want.xcodes).toBeTruthy()
  for (const { f, y } of ios) expect({ f, ...pick(y) }).toEqual({ f, ...want })
})
