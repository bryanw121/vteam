import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

// Dec 3 2026: a bare ↗ in the outside session sheet ("Directions ↗", "Book on Volleyworld ↗")
// showed as a blue emoji tile on iPhones. Arrows and other symbols iOS draws as emoji need the
// text variation selector (U+FE0E); use EXTERNAL_ARROW from constants/copy for the ↗.
const ROOTS = ['app', 'components', 'constants', 'utils', 'hooks', 'lib']
// Symbols that iOS turns into emoji when they stand alone.
const EMOJI_PRONE = /[↗↘↙↖↔↕↩↪⤴⤵▶◀☀☁☎☑☔☕☝☺♈-♓♠♣♥♦♨♻♿⚓⚠⚡⚪⚫⚽⚾✂✅✈-✍✏✒✔✖✝✡✨✳✴❄❇❌❎❓-❕❗❣❤➡⬅-⬇⬛⬜⭐⭕〰〽㊗㊙](?!︎|️|\\uFE0E|\\uFE0F)/

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

it('no symbol iOS draws as an emoji goes out without a variation selector', () => {
  const root = join(__dirname, '..')
  const found: string[] = []
  for (const r of ROOTS) {
    for (const f of files(join(root, r))) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (line.trim().startsWith('//') || line.trim().startsWith('*')) return
        if (EMOJI_PRONE.test(line)) found.push(`${relative(root, f)}:${i + 1}: ${line.trim().slice(0, 100)}`)
      })
    }
  }
  expect(found).toEqual([])
})
