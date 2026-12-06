import { readFileSync } from 'fs'
import { resolve } from 'path'

// Dec 6 2026: live had no push tokens at all. vteam only asked from a line on a game page and
// from Settings, so nobody ever turned push on and no notification reached a phone. Guard the
// pattern: the first-open sheet stays mounted in the app shell, and the permission prompt only
// ever comes from enablePush (a tap), never on its own at sign-in.
const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8')

it('mounts the first-open notifications sheet in the app shell', () => {
  expect(read('app/(app)/_layout.tsx')).toMatch(/<PushAskSheetSlot\s*\/>/)
})

it('asks the phone for permission only inside enablePush', () => {
  const src = read('utils/pushNotifications.ts')
  const calls = src.split('requestPermissionsAsync(').length - 1
  expect(calls).toBe(1)
  const enable = src.slice(src.indexOf('export async function enablePush'))
  expect(enable).toContain('requestPermissionsAsync(')
  const register = src.slice(src.indexOf('export async function registerPushToken'), src.indexOf('export async function getPushState'))
  expect(register).not.toContain('requestPermissionsAsync')
})

it('asks the browser for permission only inside enableWebPush', () => {
  const src = read('utils/pushNotifications.web.ts')
  const enable = src.slice(src.indexOf('export async function enableWebPush'))
  const before = src.slice(0, src.indexOf('export async function enableWebPush'))
  expect(before).not.toMatch(/Notification\.requestPermission|pushManager\.subscribe/)
  expect(enable).toMatch(/Notification\.requestPermission|pushManager\.subscribe/)
})

it('loads the sheet in its own chunk on web, out of the first-load scripts', () => {
  expect(read('components/PushAskSheetSlot.web.tsx')).toMatch(/lazyChunk\(\(\) => import\('\.\/PushAskSheet'\)/)
})

it("keeps the sheet's web names out of the first-load push module", () => {
  // pushNotifications.web.ts loads on every visit; the sheet's names load with its chunk (#565).
  const web = readFileSync(resolve(__dirname, '../utils/pushNotifications.web.ts'), 'utf8')
  expect(web).not.toMatch(/export (const|function|async function) (getPushState|enablePush)\b/)
})
