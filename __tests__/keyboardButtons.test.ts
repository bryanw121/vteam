/**
 * Every bottom button is tapped with the keyboard up (#799). On Dec 26-27 2026 the iPhone keyboard
 * covered Publish on New game: the tap typed a space. #796 lifted it with `<KeyboardSpace footer>` and
 * said New tournament and the welcome steps were covered only by unit tests. This keeps the pattern
 * honest:
 *  - a screen that draws its own footer and moves it with the keyboard (`useKeyboardUp`) wraps its
 *    form in `<KeyboardSpace footer>` (or is the sheet or composer that lifts itself);
 *  - every `<KeyboardSpace footer>` screen is in KEYBOARD_FLOWS: a phone flow types into one of its
 *    fields and taps its footer button with the keyboard still up, and both testIDs are real;
 *  - BottomSheet keeps lifting its own fields (its scrim is a KeyboardAvoidingView).
 * A new footer form fails here until a flow step opens it on a phone.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

const ROOT = join(__dirname, '..')

/** Screen → the flow that types into `field` and taps `button` with the keyboard up. */
const KEYBOARD_FLOWS: Record<string, { flow: string; field: string; button: string }> = {
  'app/(app)/host.tsx': { flow: 'e2e/android/flows-new/07-host-a-game.yaml', field: 'host-title-input', button: 'host-submit' },
  'app/(app)/welcome.tsx': { flow: 'e2e/android/flows-new/12-keyboard-forms.yaml', field: 'welcome-city-input', button: 'welcome-back' },
  'components/tournament/create/TournamentWizard.tsx': { flow: 'e2e/android/flows-new/12-keyboard-forms.yaml', field: 'tournament-title-input', button: 'tournament-wizard-continue' },
}

/** Files that follow the keyboard themselves and so need no footer wrapper (reviewed, with the reason). */
const LIFTS_ITSELF: Record<string, string> = {
  'components/ui/BottomSheet.tsx': 'the sheet: its scrim is a KeyboardAvoidingView (checked below)',
  'components/chat/ChatComposer.tsx': 'the chat box is pinned to the keyboard by its screen (<KeyboardSpace pinned>)',
  'components/tournament/DiscussionTab.tsx': 'the comment box: <KeyboardSpace pinned>',
}

function files(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.tsx$/.test(name) ? [relative(ROOT, path).split('\\').join('/')] : []
  })
}

const SOURCES = [...files(join(ROOT, 'app')), ...files(join(ROOT, 'components'))]
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')

/** Whether any file draws the testID: `testID="x"`, `testID: 'x'` or `testID={cond ? 'y' : 'x'}`. */
function drawsTestId(id: string): boolean {
  const re = new RegExp(`testID(=|:\\s*)["'\`]${id}["'\`]|testID=\\{[^}\\n]*["'\`]${id}["'\`]`)
  return SOURCES.some(f => re.test(readFileSync(join(ROOT, f), 'utf8')))
}

describe('bottom buttons stay reachable with the keyboard up', () => {
  const footerScreens = SOURCES.filter(f => /<KeyboardSpace\s+footer\b/.test(read(f)))
  const followers = SOURCES.filter(f => /\buseKeyboardUp\s*\(/.test(read(f)))

  it('a screen that moves its own footer with the keyboard wraps its form in <KeyboardSpace footer>', () => {
    expect(followers.filter(f => !footerScreens.includes(f) && !LIFTS_ITSELF[f])).toEqual([])
  })

  it('every <KeyboardSpace footer> screen has a phone flow that taps its button with the keyboard up', () => {
    expect(footerScreens.filter(f => !KEYBOARD_FLOWS[f])).toEqual([])
  })

  it('each flow types into the field and then taps the button, and both testIDs are drawn', () => {
    const broken: string[] = []
    for (const [screen, { flow, field, button }] of Object.entries(KEYBOARD_FLOWS)) {
      if (!SOURCES.includes(screen)) { broken.push(`${screen}: no such file (take it off KEYBOARD_FLOWS)`); continue }
      if (!existsSync(join(ROOT, flow))) { broken.push(`${screen}: ${flow} is missing`); continue }
      const yaml = readFileSync(join(ROOT, flow), 'utf8')
      const tapField = yaml.search(new RegExp(`tapOn:\\s*\\n\\s*id:\\s*${field}\\s*\\n`))
      const typed = tapField < 0 ? -1 : yaml.indexOf('inputText:', tapField)
      const tapButton = typed < 0 ? -1 : yaml.slice(typed).search(new RegExp(`tapOn:\\s*\\n\\s*id:\\s*${button}\\s*\\n`))
      if (tapField < 0 || typed < 0 || tapButton < 0) broken.push(`${screen}: ${flow} must tap ${field}, type, then tap ${button}`)
      // Nothing that closes the keyboard between typing and the tap.
      else if (/hideKeyboard|pressKey:\s*(Enter|Back)/.test(yaml.slice(typed, typed + tapButton))) broken.push(`${screen}: ${flow} closes the keyboard before tapping ${button}`)
      for (const id of [field, button]) if (!drawsTestId(id)) broken.push(`${screen}: nothing draws testID ${id}`)
    }
    expect(broken).toEqual([])
  })

  it('the lists only hold real files', () => {
    expect(Object.keys(LIFTS_ITSELF).filter(f => !SOURCES.includes(f))).toEqual([])
    expect(Object.keys(KEYBOARD_FLOWS).filter(f => !footerScreens.includes(f))).toEqual([])
  })

  it('BottomSheet lifts its fields above the keyboard', () => {
    expect(read('components/ui/BottomSheet.tsx')).toMatch(/<KeyboardAvoidingView\b/)
  })
})
