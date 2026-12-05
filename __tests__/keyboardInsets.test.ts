import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'

// Dec 5 2026: on the iPhone app the keyboard covered the username and password fields on
// sign in, because the page's ScrollView didn't move them above it (Android resizes the
// window, iOS doesn't). Every vertical scroll view on a screen with a text field sets
// `automaticallyAdjustKeyboardInsets`, so the field being typed in scrolls into view.
// Screens that wrap themselves in a KeyboardAvoidingView handle it there instead.
const ROOT = resolve(__dirname, '..')

/** Frames whose fields arrive as children, so the file itself shows no text field. */
const FORM_FRAMES = ['components/auth/AuthScreen.tsx']

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx$/.test(name) && !/\.web\.tsx$/.test(name) ? [path] : []
  })
}

/** The opening tag of each <ScrollView> / <DocScrollView>, props and all. */
export function scrollViewTags(src: string): string[] {
  const tags: string[] = []
  const re = /<(Doc)?ScrollView\b/g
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

const files = sources(join(ROOT, 'app'))
  .map(file => file.slice(ROOT.length + 1))
  .filter(file => /<(Input|TextInput)\b/.test(readFileSync(join(ROOT, file), 'utf8')))
  .concat(FORM_FRAMES)

describe('the keyboard never covers a text field', () => {
  it('finds the scroll view tags', () => {
    expect(scrollViewTags('<ScrollView a={() => 1} b>x</ScrollView><DocScrollView c>')).toEqual(['<ScrollView a={() => 1} b>', '<DocScrollView c>'])
  })

  it('screens with text fields scroll the field above the keyboard', () => {
    const missing = files.flatMap(file => {
      const src = readFileSync(join(ROOT, file), 'utf8')
      if (src.includes('KeyboardAvoidingView')) return []
      return scrollViewTags(src)
        .filter(tag => !/\bhorizontal\b/.test(tag) && !tag.includes('automaticallyAdjustKeyboardInsets'))
        .map(tag => `${file}: ${tag.split('\n')[0]}`)
    })
    expect(missing).toEqual([])
  })
})
