/**
 * Feed and tournament cards show their whole text (UAT, Dec 5 2026, #542): on desktop Events
 * 20+ card titles ended in "…" ("Austin Velocity Fall/Winter Adult Open Gym", "Wednesday Night
 * Indoor Volleyball | Montopolis | 6v6"), and on phones the outside tournament kicker
 * ("TOURNAMENT · INDOOR · VEX VOLLEYB…") and venue lines were cut. On the web numberOfLines
 * is a hard ellipsis; native shrinks a single line first (noTruncation.test.tsx), but a long
 * title still ends in "…" there too. Bryan doesn't want truncated text anywhere.
 *
 * Guard: the cards may clamp only the short fixed-width pieces listed here (a start time in
 * its block, a status line, the spots count, the date badge that shrinks to fit). A title,
 * kicker, venue, price or "when" line with numberOfLines fails, and so does any new clamp.
 */
import fs from 'fs'
import path from 'path'

const ROOT = path.join(__dirname, '..')

/** file → the text each allowed clamp holds (matched in the next 3 lines). */
const ALLOWED: Record<string, string[]> = {
  'components/EventCard.tsx': ['spotsText(', 'spotsText('],
  'components/ExternalSessionCard.tsx': ['{startLabel}', '{confirmation.note}', '{finding}'],
  'components/ExternalProgramCard.tsx': ['{badge.days}'],
}

describe('feed cards never cut their text', () => {
  it.each(Object.keys(ALLOWED))('%s clamps only its short fixed pieces', file => {
    const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')
    const clamped = lines
      .map((line, i) => (/numberOfLines=/.test(line) ? lines.slice(i, i + 4).join(' ') : null))
      .filter((x): x is string => x !== null)
    const allowed = [...ALLOWED[file]]
    const unexpected = clamped.filter(block => {
      const k = allowed.findIndex(a => block.includes(a))
      if (k === -1) return true
      allowed.splice(k, 1)
      return false
    })
    expect(unexpected.map(b => b.trim().slice(0, 120))).toEqual([])
  })
})
