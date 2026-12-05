/**
 * Buttons in one voice (Dec 3 2026): every button, chip and sheet title is sentence case
 * ("Join waitlist", "Publish schedule"), the way 71 of the app's 83 button labels already
 * were. Twelve were Title Case, sometimes beside a sentence-case one on the same screen
 * ("Register Team" next to "Sign up solo"). This scan fails on a new one.
 *
 * Checked: literal `label="…"` on `Button`, `OrgButton` and `Chip`, literal `title="…"` on
 * `BottomSheet` and `ConfirmDialog`, `label: '…'` entries in `CREATE_MENU`-style option
 * lists are not (they are menu rows), and the event footer's words (`EVENT_FOOTER_COPY`).
 * A later capitalised word is allowed when it is a name (`PROPER_NOUNS`), an acronym or a
 * number, or follows a colon.
 */
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { EVENT_FOOTER_COPY, SETTINGS_SCREENS } from '../constants/copy'

const ROOT = resolve(__dirname, '..')

/** Names that keep their capital anywhere in a label. */
const PROPER_NOUNS = new Set([
  'Squarespace', 'Venmo', 'Google', 'Apple', 'NAGVA', 'USAV', 'Skelly', 'Schelagg', 'Austin', 'Reclub',
  'Volleyball', // "USA Volleyball", the organisation
  'Team', // "Team A" / "Team B": the scorekeeper's default team names
  'A', 'B', 'I', 'OK',
  'Events', 'Clubs', 'Chat', 'Profile', // tab names used as destinations ("Go to Events")
  'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun',
])

function files(dir: string): string[] {
  const full = join(ROOT, dir)
  return readdirSync(full).flatMap(name => {
    const path = join(full, name)
    if (statSync(path).isDirectory()) return files(relative(ROOT, path))
    return /\.tsx$/.test(name) ? [path] : []
  })
}

/** The words after the first that are capitalised and aren't names, acronyms or numbers. */
export function titleCaseWords(label: string): string[] {
  const words = label.split(/\s+/).filter(Boolean)
  return words.slice(1).filter((w, i) => {
    const word = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')
    if (!word || !/^[A-Z]/.test(word)) return false
    if (PROPER_NOUNS.has(word)) return false
    if (/^[A-Z0-9]+$/.test(word) && word.length > 1) return false // acronym (RSVP, NAGVA)
    if (/[:.!?]$/.test(words[i])) return false // a new sentence or "Label: Value"
    return true
  })
}

const LABEL = /<(Button|OrgButton|Chip)\b[^>]*?\slabel="([^"]+)"/gs
const TITLE = /<(BottomSheet|ConfirmDialog|ScreenHeader)\b[^>]*?\stitle="([^"]+)"/gs

function offenders(): string[] {
  const out: string[] = []
  for (const file of [...files('app'), ...files('components')]) {
    const src = readFileSync(file, 'utf8')
    for (const re of [LABEL, TITLE]) {
      for (const m of src.matchAll(re)) {
        if (titleCaseWords(m[2]).length) out.push(`${relative(ROOT, file)}: ${m[1]} "${m[2]}"`)
      }
    }
  }
  return out
}

describe('button labels are sentence case', () => {
  it('knows Title Case from sentence case', () => {
    expect(titleCaseWords('Join Waitlist')).toEqual(['Waitlist'])
    expect(titleCaseWords('Join waitlist')).toEqual([])
    expect(titleCaseWords('Pay $12 on Squarespace')).toEqual([])
    expect(titleCaseWords('Go to Events')).toEqual([])
    expect(titleCaseWords('Export to PDF')).toEqual([])
    expect(titleCaseWords('Step 2: Pick teams')).toEqual([])
  })

  it('every literal button, chip and sheet title in app/ and components/', () => {
    expect(offenders()).toEqual([])
  })

  // Screen titles too (#526: "Your Badges", "Upcoming Events"): ScreenHeader titles above, and the settings pages' titles.
  it('settings screen titles', () => {
    const bad = Object.values(SETTINGS_SCREENS).map(s => s.title).filter(t => titleCaseWords(t).length)
    expect(bad).toEqual([])
  })

  it("the event footer's words", () => {
    const bad = Object.values(EVENT_FOOTER_COPY).filter(label => titleCaseWords(label).length)
    expect(bad).toEqual([])
  })
})
