import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

// Dec 5 2026: the pgTAP job failed on main and four PRs with "error from registry: Rate exceeded"
// while pulling Supabase's images. Every `supabase start` in a workflow retries.
describe('CI retries pulling Supabase images', () => {
  const dir = join(__dirname, '../.github/workflows')
  const workflows = readdirSync(dir).filter(f => /\.ya?ml$/.test(f)).map(f => join(dir, f))
  it('every supabase start sits in a retry loop', () => {
    for (const file of workflows) {
      const src = readFileSync(file, 'utf8')
      for (const m of src.matchAll(/^(.*)supabase start\b.*$/gm)) {
        const before = src.slice(Math.max(0, m.index! - 400), m.index!)
        expect({ file, line: m[0].trim(), retried: /for attempt in/.test(before) }).toEqual({ file, line: m[0].trim(), retried: true })
      }
    }
  })
})
