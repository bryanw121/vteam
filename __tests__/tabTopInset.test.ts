// The tabs layout (app/(app)/(tabs)/_layout.tsx) pads every tab by the status bar (topInset).
// Dec 5 2026: after #533 moved that padding into the layout, Clubs and Chat still added
// insets.top themselves, so on iPhone their titles sat a status bar lower than Events.
// A tab screen never adds the top inset; the layout owns it.
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

const MAIN = join(__dirname, '..', 'app', '(app)', '(tabs)', '(main)')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(name) ? [p] : []
  })
}

describe('tab screens leave the top inset to the tabs layout', () => {
  it('the layout pads the top by the safe area', () => {
    const layout = readFileSync(join(MAIN, '..', '_layout.tsx'), 'utf8')
    expect(layout).toMatch(/paddingTop:\s*topInset/)
  })

  for (const file of files(MAIN)) {
    it(`${file.slice(MAIN.length + 1)} adds no top inset`, () => {
      const src = readFileSync(file, 'utf8')
      expect(src).not.toMatch(/insets\.top|SafeAreaView[^>]*edges=\{\[[^\]]*'top'/)
    })
  }
})
