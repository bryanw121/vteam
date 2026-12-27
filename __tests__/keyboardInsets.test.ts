import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'

// Dec 5 2026: on the iPhone app the keyboard covered the username and password fields on sign in,
// because the page's ScrollView didn't move them above it. Every vertical scroll view on a screen
// with a text field sets `automaticallyAdjustKeyboardInsets` for the iPhone.
// Dec 21 2026: this file said "Android resizes the window". It no longer does: the app draws edge to
// edge, so the keyboard slides over the page and covered the last fields and the submit button. The
// same scroll view sits in <KeyboardSpace> (components/ui), which makes the room on Android.
// Screens that wrap themselves in a KeyboardAvoidingView handle it there, if it has a behaviour on Android.
const ROOT = resolve(__dirname, '..')

/** Frames whose fields arrive as children, so the file itself shows no text field. */
const FORM_FRAMES = ['components/auth/AuthScreen.tsx']

/** Forms that don't make room for Android's keyboard yet. Shrink-only: wrap the scroller in <KeyboardSpace> and remove the line. */
const NO_ANDROID_ROOM = [
  'app/(app)/scorekeeper/[id]/index.tsx',
  'app/(app)/(tabs)/(main)/profile/index.tsx',
  'app/(app)/club/create.tsx',
  'app/(app)/scorekeeper/new.tsx',
  'app/(app)/scores/[id]/keep.tsx',
  'app/(app)/search.tsx',
]

/** Files where a tap still only closes the keyboard. Shrink-only: add keyboardShouldPersistTaps="handled" and remove the line. */
const TAPS_NOT_KEPT = [
  'components/events/SavedFilters.tsx',
  'components/tournament/MatchEditForm.tsx',
]

/** Frames that scroll a caller's fields: held to the same rules. */
const SCROLLING_FRAMES = [...FORM_FRAMES, 'components/ui/BottomSheet.tsx', 'components/ui/ConfirmDialog.tsx']

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx$/.test(name) && !/\.web\.tsx$/.test(name) ? [path] : []
  })
}

/** The opening tag of each scroller (<ScrollView>, <DocScrollView>, <FlatList>, <SectionList>), props and all. */
export function scrollerTags(src: string, names = 'ScrollView|DocScrollView|FlatList|SectionList'): string[] {
  const tags: string[] = []
  const re = new RegExp(`<(?:Animated\\.)?(?:${names})\\b(?!Instance)`, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    let depth = 0
    let i = m.index + m[0].length
    for (; i < src.length; i++) {
      const c = src[i]
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0 && src[i - 1] !== '=') break
    }
    tags.push(src.slice(m.index, i + 1))
  }
  return tags
}
/** A footer or button right under a <ScrollView>, in the same <KeyboardSpace> or screen frame. */
export const footerUnderForm = (src: string) => /<KeyboardSpace\b|automaticallyAdjustKeyboardInsets/.test(src)
  && [...src.matchAll(/<\/ScrollView>([\s\S]*?)<\/(?:KeyboardSpace|ScreenContainer)>/g)].some(m => /footer|<Button\b/i.test(m[1]))
const scrollViewTags = (src: string) => scrollerTags(src, 'ScrollView|DocScrollView')

const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const withField = (dir: string) => sources(join(ROOT, dir))
  .map(file => file.slice(ROOT.length + 1))
  .filter(file => /<(Input|TextInput)\b/.test(read(file)))
const screens = withField('app').concat(FORM_FRAMES)
/** Screens whose fields are in their components are known by the iPhone's prop. */
const forms = [...new Set([...screens, ...sources(join(ROOT, 'app')).map(f => f.slice(ROOT.length + 1)).filter(f => /^\s*[^/*]*automaticallyAdjustKeyboardInsets/m.test(read(f)) || /<KeyboardSpace footer>/.test(read(f)))])]

describe('the keyboard never covers a text field', () => {
  it('finds the scroll view tags', () => {
    expect(scrollViewTags('<ScrollView a={() => 1} b>x</ScrollView><DocScrollView c>')).toEqual(['<ScrollView a={() => 1} b>', '<DocScrollView c>'])
    expect(scrollerTags('useRef<ScrollViewInstance>(null); <FlatList data={x => 1} />')).toEqual(['<FlatList data={x => 1} />'])
  })

  it('iPhone: screens with text fields scroll the field above the keyboard', () => {
    const missing = screens.flatMap(file => {
      const src = read(file)
      if (src.includes('KeyboardAvoidingView') || src.includes('<KeyboardSpace footer>')) return []
      return scrollViewTags(src)
        .filter(tag => !/\bhorizontal\b/.test(tag) && !tag.includes('automaticallyAdjustKeyboardInsets'))
        .map(tag => `${file}: ${tag.split('\n')[0]}`)
    })
    expect(missing).toEqual([])
  })

  it('Android: the same screens make room for the keyboard themselves', () => {
    const covered = forms.filter(file => {
      const src = read(file)
      if (!scrollerTags(src).some(tag => !/\bhorizontal\b/.test(tag))) return false
      // `ios ? 'padding' : undefined` does nothing on Android.
      const avoids = /<KeyboardAvoidingView\b/.test(src) && !/'padding'\s*:\s*undefined\}/.test(src)
      return !/<KeyboardSpace\b/.test(src) && !avoids
    })
    expect(covered.sort()).toEqual([...NO_ANDROID_ROOM].sort())
  })

  it('a button that stays under a form is lifted above the keyboard on iPhone too', () => {
    // Dec 26 2026: Publish on New game sat behind the iPhone's keyboard while the name was typed.
    const files = [...sources(join(ROOT, 'app')), ...sources(join(ROOT, 'components'))].map(f => f.slice(ROOT.length + 1))
    const footed = files.filter(f => footerUnderForm(read(f)))
    expect(footed.sort()).toEqual(expect.arrayContaining(['app/(app)/host.tsx', 'app/(app)/welcome.tsx', 'components/tournament/create/TournamentWizard.tsx']))
    for (const f of footed) {
      const src = read(f)
      expect([f, /<KeyboardSpace (footer|pinned)>/.test(src)]).toEqual([f, true])
    }
    // The scroller gets shorter, so it brings the field back into view itself: never both.
    for (const f of files.filter(f => /<KeyboardSpace footer>/.test(read(f)) && !f.endsWith('ui/KeyboardSpace.tsx'))) {
      const tags = scrollViewTags(read(f)).filter(tag => !/\bhorizontal\b/.test(tag))
      expect([f, tags.every(tag => tag.includes('{...scrollProps}') && !tag.includes('automaticallyAdjustKeyboardInsets'))]).toEqual([f, true])
    }
  })

  it('a KeyboardAvoidingView outside these screens has a behaviour on Android too', () => {
    const none = sources(join(ROOT, 'components')).map(f => f.slice(ROOT.length + 1))
      .filter(f => /<KeyboardAvoidingView\b[^>]*'padding'\s*:\s*undefined\}/s.test(read(f)))
    // ClubPostCard's post composer: shrink-only.
    expect(none).toEqual(['components/ClubPostCard.tsx'])
  })
})

/**
 * Dec 21 2026: with the keyboard up, the first tap on a search result or an Invite button only closed
 * the keyboard (React Native's default), and the second tap did it. Every scroller in a file with a
 * text field keeps taps, sideways ones too: any scroller between the finger and the button can eat the tap.
 */
it('the first tap works with the keyboard up', () => {
  const eats = [...new Set([...withField('app'), ...withField('components'), ...SCROLLING_FRAMES])].filter(file =>
    scrollerTags(read(file)).some(tag => !/keyboardShouldPersistTaps="(handled|always)"/.test(tag)))
  expect(eats.sort()).toEqual([...TAPS_NOT_KEPT].sort())
})

it('a dialog that can hold a text field stays above the keyboard', () => {
  // Dec 21 2026: "Add a +1" and "Deny request" hid their buttons behind the iPhone keyboard.
  for (const f of ['components/ui/ConfirmDialog.tsx', 'components/ui/BottomSheet.tsx']) {
    expect([f, /<KeyboardAvoidingView\b/.test(read(f))]).toEqual([f, true])
  }
})
