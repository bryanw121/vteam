import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Dec 8 2026: `(await import('expo-device')).default.isDevice` threw on the iPhone build (the
 * module has named exports only), so push setup never ran on any phone. Read named exports.
 */
test('expo-device is read through its named exports', () => {
  const src = readFileSync(join(__dirname, '..', 'utils/pushNotifications.ts'), 'utf8')
  expect(src).not.toMatch(/\.default\.isDevice/)
  expect(src).toMatch(/return Device\.isDevice/)
})
