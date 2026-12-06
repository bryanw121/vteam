import { File, Paths } from 'expo-file-system'
import { parseAppearance } from '../constants/colorScheme'
import type { AppearancePref } from '../constants/colorScheme'

// Native: the choice lives in a small file, because it has to be read
// synchronously at startup (AsyncStorage can't be) before any colour is used.

const FILE_NAME = 'vteam-appearance.txt'

function file(): File | null {
  try { return new File(Paths.document, FILE_NAME) } catch { return null }
}

export function readAppearancePref(): AppearancePref {
  try {
    const f = file()
    return parseAppearance(f && f.exists ? f.textSync().trim() : null)
  } catch {
    return parseAppearance(null)
  }
}

export function writeAppearancePref(pref: AppearancePref): void {
  try {
    const f = file()
    if (!f) return
    if (!f.exists) f.create()
    f.writeSync(pref)
  } catch {}
}

// When the app last restarted itself to follow the device's light/dark switch, so a device
// that keeps reporting a scheme the app can't start in never makes it restart in a loop.
const FOLLOW_FILE = 'vteam-appearance-follow.txt'

export function readFollowReloadAt(): number | null {
  try {
    const f = new File(Paths.document, FOLLOW_FILE)
    if (!f.exists) return null
    const n = Number(f.textSync().trim())
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

export function writeFollowReloadAt(at: number): void {
  try {
    const f = new File(Paths.document, FOLLOW_FILE)
    if (!f.exists) f.create()
    f.writeSync(String(at))
  } catch {}
}
