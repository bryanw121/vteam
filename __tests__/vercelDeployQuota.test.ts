// Dec 6 2026: production stopped deploying ("Deployment rate limited — retry in 24 hours").
// Vercel's plan allows a fixed number of deployments a day, and every push to a PR branch
// started one, even though ignoreCommand then skipped the build. A day of busy PRs used the
// whole allowance and main's merges never reached the site.
// Only main (production) and beta (the beta site) may create deployments at all.
import { readFileSync } from 'fs'
import { join } from 'path'
import { minimatch } from 'minimatch'

const config = JSON.parse(readFileSync(join(__dirname, '..', 'vercel.json'), 'utf8'))
const rules: Record<string, boolean> = config.git?.deploymentEnabled ?? {}

// Vercel: a branch deploys when any matching rule is true; unmatched branches deploy.
function deploys(branch: string): boolean {
  const matching = Object.entries(rules).filter(([pattern]) => minimatch(branch, pattern))
  if (matching.length === 0) return true
  return matching.some(([, on]) => on)
}

describe('Vercel deploys only main and beta', () => {
  it('turns automatic deployments off for every other branch', () => {
    expect(typeof rules).toBe('object')
    for (const branch of ['feat/games-by-city', 'fix/x', 'claude/some-task', 'dependabot/npm/foo', 'topic']) {
      expect(deploys(branch)).toBe(false)
    }
  })

  it('still deploys production and the beta site', () => {
    expect(deploys('main')).toBe(true)
    expect(deploys('beta')).toBe(true)
  })
})
