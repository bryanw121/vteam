#!/usr/bin/env node
// Fails when the Android build asks for a permission nobody reviewed.
// Google Play rejects apps for permissions they don't need (photos/media,
// background location, SMS...), and a library upgrade can add one silently.
// Run after `expo prebuild --platform android`; CI's Android app job does.
// To allow a new permission: add it to ALLOWED with why, and update the Play
// Console's Data safety form in the same PR.
import { readFileSync } from 'node:fs'

export const ALLOWED = {
  'android.permission.INTERNET': 'talking to Supabase',
  'android.permission.ACCESS_COARSE_LOCATION': 'expo-location (#551): approximate location once on open to pick the nearest city; never saved',
  'android.permission.VIBRATE': 'scorekeeper clock alert',
  'android.permission.READ_CALENDAR': 'expo-calendar: find the calendar to add a game to',
  'android.permission.WRITE_CALENDAR': 'expo-calendar: add a game to the calendar',
  'android.permission.READ_EXTERNAL_STORAGE': 'expo-file-system / image picker on Android 12 and older',
  'android.permission.ACCESS_NETWORK_STATE': 'network status',
  'android.permission.POST_NOTIFICATIONS': 'push notifications',
  'android.permission.RECEIVE_BOOT_COMPLETED': 'notifications after a restart',
  'android.permission.WAKE_LOCK': 'notifications',
  'android.permission.USE_BIOMETRIC': 'secure storage',
  'android.permission.USE_FINGERPRINT': 'secure storage',
  'com.google.android.c2dm.permission.RECEIVE': 'push notifications',
}

export function requestedPermissions(manifestXml) {
  const out = []
  for (const m of manifestXml.matchAll(/<uses-permission(?:-sdk-23)?\b([^>]*)>/g)) {
    const attrs = m[1]
    if (/tools:node="remove"/.test(attrs)) continue
    const name = /android:name="([^"]+)"/.exec(attrs)?.[1]
    if (name) out.push(name)
  }
  return out
}

export function unreviewed(names) {
  return names.filter((n) => !(n in ALLOWED) && !n.endsWith('.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'))
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const path = process.argv[2] ?? 'android/app/src/main/AndroidManifest.xml'
  const bad = unreviewed(requestedPermissions(readFileSync(path, 'utf8')))
  if (bad.length) {
    console.error(`Android build asks for permissions nobody reviewed:\n  ${bad.join('\n  ')}\nBlock them in app.json (android.blockedPermissions) or add them to ALLOWED in scripts/android-permissions.mjs with a reason.`)
    process.exit(1)
  }
  console.log('Android permissions: all reviewed.')
}
