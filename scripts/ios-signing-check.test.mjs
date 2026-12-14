import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { signingProblems } from './ios-signing-check.mjs'

const setUp = JSON.parse(readFileSync(new URL('../config/ios-signing.json', import.meta.url), 'utf8'))
const app = (entitlements = {}, appExtensions = []) => ({
  ios: { bundleIdentifier: 'com.vteamvolleyball.app', entitlements },
  extra: { eas: { build: { experimental: { ios: { appExtensions } } } } },
})
const group = { 'com.apple.security.application-groups': ['group.com.vteamvolleyball.app'] }

test('today\'s app and widget are set up', () => {
  const widget = { bundleIdentifier: 'com.vteamvolleyball.app.ExpoWidgetsTarget', entitlements: group }
  assert.deepEqual(signingProblems(app({ ...group, 'aps-environment': 'production', 'com.apple.developer.applesignin': ['Default'] }, [widget]), setUp), [])
})

test('a new extension target fails (the Dec 13 widget)', () => {
  const p = signingProblems(app({}, [{ bundleIdentifier: 'com.vteamvolleyball.app.NewExtension', entitlements: {} }]), setUp)
  assert.match(p[0], /NewExtension: new iPhone target/)
})

test('a new App Group or capability fails', () => {
  assert.equal(signingProblems(app({ 'com.apple.security.application-groups': ['group.other'] }), setUp).length, 1)
  assert.match(signingProblems(app({ 'com.apple.developer.healthkit': true }), setUp)[0], /healthkit/)
})
