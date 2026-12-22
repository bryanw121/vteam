import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

// #623: iPhones draw emoji in full colour, so an emoji used as decoration (a faded 🏆 behind a
// header, a 🏆 inside a chip) looks unlike the rest of the app (#475 removed emoji glyphs for this).
// The tournament header's 🏆 watermark and the create preview's 🏆 chip were the last approved
// ones to go. A watermark draws an Ionicon or nothing; this fails on a new emoji in one.
// Shrink-only: files still drawing an emoji watermark. Remove an entry once its watermark goes.
const STILL_EMOJI_WATERMARK = ['components/EventCard.tsx']

const ROOTS = ['app', 'components']
const EMOJI = /\p{Extended_Pictographic}/u

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx$/.test(name) ? [p] : []
  })
}

function emojiWatermarks(text: string): number[] {
  const lines = text.split('\n')
  const hits: number[] = []
  lines.forEach((line, i) => {
    if (!/watermark/i.test(line)) return
    // The watermark's own element and the few lines inside it.
    if (lines.slice(i, i + 4).some(l => EMOJI.test(l.replace(/\/\/.*$/, '')))) hits.push(i + 1)
  })
  return hits
}

it('no emoji drawn as a watermark (decoration) outside the shrinking list', () => {
  const root = join(__dirname, '..')
  const found = ROOTS.flatMap(r => files(join(root, r)))
    .map(f => ({ file: relative(root, f).split('\\').join('/'), lines: emojiWatermarks(readFileSync(f, 'utf8')) }))
    .filter(x => x.lines.length > 0)
  expect(found.filter(x => !STILL_EMOJI_WATERMARK.includes(x.file)).map(x => `${x.file}:${x.lines.join(',')}`)).toEqual([])
  // Shrink-only: an entry whose watermark is gone must leave the list.
  expect(STILL_EMOJI_WATERMARK.filter(f => !found.some(x => x.file === f))).toEqual([])
})

it('a tournament chip label carries no emoji', () => {
  for (const f of ['PlaysStep', 'FormatSheet', 'ScoringSheet']) {
    expect(readFileSync(join(__dirname, '..', `components/tournament/create/${f}.tsx`), 'utf8')).not.toMatch(EMOJI)
  }
})
