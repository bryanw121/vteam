import { readFileSync, readdirSync } from 'fs'
import { join, resolve } from 'path'

// Dec 4 2026 (#498): the Maestro flows tapped "Me", "Chat", "Experiments" and
// "Check out our tour" by their words. Android reads a button's child text, but
// iOS exposes an accessible button only by its accessibilityLabel ("Profile",
// not "Me"), so the same flows failed on the iPhone simulator. Flows tap the
// app's own controls by testID; words are only for system dialogs the app
// doesn't draw (Android's "isn't responding", permission prompts, iOS's
// "Open in VTeam?" "Save password?" and the iOS keyboard's go and next keys).
const FLOWS = resolve(__dirname, '..', 'e2e', 'android', 'flows')

/** System dialog buttons a flow may tap by their words. */
const SYSTEM_DIALOG_BUTTONS = new Set(['Wait', 'Allow', 'Open', 'Cancel', 'Not Now', 'go', 'next'])

/** Every text a flow taps or scrolls to by words: `tapOn: "X"`, `tapOn:\n  text: "X"`, `element: "X"`. */
export function textTargets(yaml: string): string[] {
  const out: string[] = []
  for (const m of yaml.matchAll(/^[ \t]*-?[ \t]*tapOn:[ \t]*["']?([^"'\n{]+?)["']?[ \t]*$/gm)) out.push(m[1])
  for (const m of yaml.matchAll(/^[ \t]*-?[ \t]*tapOn:[ \t]*\n[ \t]+text:[ \t]*["']?([^"'\n]+?)["']?[ \t]*$/gm)) out.push(m[1])
  for (const m of yaml.matchAll(/^\s*element:\s*["']([^"'\n]+)["']\s*$/gm)) out.push(m[1])
  return out
}

describe('Maestro flows tap app controls by testID', () => {
  it('finds text targets', () => {
    expect(textTargets('- tapOn: "Me"\n- tapOn:\n    id: tab-chat\n- tapOn:\n    text: "Clubs"\n    index: 0\n  element: "Experiments"\n'))
      .toEqual(['Me', 'Clubs', 'Experiments'])
  })

  for (const name of readdirSync(FLOWS).filter(f => f.endsWith('.yaml'))) {
    it(`${name} taps only system dialogs by their words`, () => {
      const bad = textTargets(readFileSync(join(FLOWS, name), 'utf8')).filter(t => !SYSTEM_DIALOG_BUTTONS.has(t))
      expect(bad).toEqual([])
    })
  }
})
