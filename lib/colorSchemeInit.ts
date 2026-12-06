import { Appearance } from 'react-native'
import { resolveColorScheme } from '../constants/colorScheme'
import { readAppearancePref } from './appearanceStore'

// Runs before any other app module (entry.js imports it first), so
// constants/theme.ts sees the scheme when it builds its colours. Every
// StyleSheet reads those colours once, so a change applies on the next launch.
const pref = readAppearancePref()
;(globalThis as { __vteamColorScheme?: string }).__vteamColorScheme =
  resolveColorScheme(pref, Appearance.getColorScheme())
// A fixed choice also sets the system parts (pickers, keyboard, alerts) to match.
if (pref !== 'system') {
  try { Appearance.setColorScheme(pref) } catch {}
}

// Match device: restart in the new scheme when the phone switches light/dark (Dec 6 2026).
// Started here, in the native-only file, so the web's first-load scripts don't grow; required
// after this tick because lib/appearance imports constants/theme, which must see the scheme above.
setTimeout(() => {
  try { require('./appearance').startAppearanceFollow() } catch {}
}, 0)
