import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { ADS_LAUNCHED } from '../constants/ads'

/**
 * Nov 30 2026: until ads launch, players must not learn they were ever planned. Every file that
 * shows ads or the ad-free offer to a player checks ADS_LAUNCHED, so a new surface can't slip out.
 */
describe('ads stay hidden until they launch', () => {
  it('are off for now', () => {
    expect(ADS_LAUNCHED).toBe(false)
  })

  // Files that only draw what the feed screen planned with useFeedAds(useAdsEnabled()), which is
  // nothing while ADS_LAUNCHED is false. A new file that mentions ads must check the switch itself
  // or be listed here with why.
  const RENDER_ONLY: Record<string, string> = {
    'components/ads/FeedBanner.tsx': 'draws a banner the feed planned',
    'components/ads/SponsoredLabel.tsx': 'labels a sponsored slot the feed planned',
    'components/events/EventsFeedMobile.tsx': 'places the planned ads (cards.adPlan, sponsoredIds)',
    'components/events/EventsFeedDesktop.tsx': 'places the planned ads (cards.adPlan, sponsoredIds)',
  }

  it('every player-facing mention of ads is behind ADS_LAUNCHED', () => {
    const ROOT = resolve(__dirname, '..')
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.tsx$/.test(name)) files.push(p)
      }
    }
    for (const dir of ['app', 'components']) walk(join(ROOT, dir))
    const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    // Words a player would read about ads; admin screens (metrics) are for us, not players.
    const ADS = /ad-free|Sponsored|\badvert|\bAds?\b(?=[ ,.'"])/i
    // What a player can read: string literals and JSX text, not identifiers like sponsoredIds.
    const readable = (src: string) => [
      ...[...src.replace(/^import[^\n]*$/gm, '').matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map(m => m[2]),
      ...[...src.matchAll(/>([^<>{}]+)</g)].map(m => m[1]),
    ]
    const offenders = files
      .map(f => [relative(ROOT, f), code(readFileSync(f, 'utf8'))] as const)
      .filter(([f]) => !f.includes('metrics') && !(f.split('\\').join('/') in RENDER_ONLY))
      .filter(([, src]) => readable(src).some(t => ADS.test(t)) && !/ADS_LAUNCHED|useAdsEnabled/.test(src))
      .map(([f]) => f)
    expect(offenders).toEqual([])
  })
})

jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: null }) }))
jest.mock('../hooks/useAdFree', () => ({ useAdFreeStatus: (o?: { enabled?: boolean }) => ({ data: null, error: null, enabled: o?.enabled }) }))

describe('useAdsEnabled', () => {
  it('shows no ads to anyone, guests included, while ads are off', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useAdsEnabled } = require('../hooks/useAdsEnabled') as typeof import('../hooks/useAdsEnabled')
    expect(useAdsEnabled()).toBe(false)
  })
})
