import { cityWall } from './helpers/clock'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { cardStartTime } from '../utils/outsideSession'

describe('feed cards show the start time only (Nov 30 2026)', () => {
  it('formats a start as "6:00pm"', () => {
    expect(cardStartTime(cityWall(2026, 12, 4, 18, 0).toISOString())).toBe('6:00pm')
    expect(cardStartTime(cityWall(2026, 12, 4, 9, 30).toISOString())).toBe('9:30am')
    expect(cardStartTime(cityWall(2026, 12, 4, 0, 5).toISOString())).toBe('12:05am')
  })

  it('no card draws a "to <end>" range', () => {
    const ROOT = resolve(__dirname, '..')
    const cards: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (/Card(Inner)?\.tsx$/.test(name)) cards.push(p)
      }
    }
    walk(join(ROOT, 'components'))
    const offenders = cards
      .filter(f => /`to \$\{/.test(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')))
      .map(f => relative(ROOT, f))
    expect(offenders).toEqual([])
  })
})
