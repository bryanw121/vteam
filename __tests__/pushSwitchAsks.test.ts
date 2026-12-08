import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Dec 7 2026: on the phone apps only the first-open sheet asked iOS for permission, so a phone
 * that never saw it (VTeam missing from iPhone Settings → Notifications) had no way to get push.
 * Settings → Notifications' "Push on this phone" switch must ask too.
 */
test('the phone push switch asks for permission when turned on', () => {
  const src = readFileSync(join(__dirname, '..', 'app/(app)/(tabs)/settings/notifications.tsx'), 'utf8')
  expect(src).toMatch(/import \{ enablePush \} from '[./]+\/utils\/pushAskPlatform'/)
  expect(src).toMatch(/testID="push-all"/)
  expect(src).toMatch(/onValueChange=\{v => void setPushOn\(v\)\}/)
  expect(src).toMatch(/await enablePush\(\)/)
})
