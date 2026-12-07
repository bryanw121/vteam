#!/usr/bin/env node
// Gets the newest iOS production build to the external TestFlight group (default "Friends"):
// uploads it from Expo if it never reached App Store Connect, then adds it to the group and
// asks for Beta App Review (TestFlight's beta check, not App Store review). Safe to run any
// number of times: it only does what is missing. Run by .github/workflows/testflight-friends.yml.
//
// Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY (App Store Connect API key, App Manager),
//      EXPO_TOKEN, optional TESTFLIGHT_GROUP. Never submits anything for App Store review.
import { createSign } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { nextStep, newestEasBuild } from './testflight-friends-lib.mjs'

const APP_ID = '6843141800'
const GROUP = process.env.TESTFLIGHT_GROUP || 'Friends'
const API = 'https://api.appstoreconnect.apple.com/v1'

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function ascToken() {
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' }))
  const now = Math.floor(Date.now() / 1000)
  const payload = b64url(JSON.stringify({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' }))
  const signer = createSign('SHA256')
  signer.update(`${header}.${payload}`)
  const sig = signer.sign({ key: process.env.ASC_PRIVATE_KEY.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' })
  return `${header}.${payload}.${b64url(sig)}`
}

const token = ascToken()
async function asc(path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  })
  const text = await res.text()
  if (!res.ok) {
    const err = new Error(`App Store Connect ${init.method || 'GET'} ${path}: ${res.status} ${text.slice(0, 400)}`)
    err.status = res.status
    throw err
  }
  return text ? JSON.parse(text) : null
}

const easList = JSON.parse(
  execFileSync('npx', ['eas', 'build:list', '--platform', 'ios', '--buildProfile', 'production', '--status', 'finished', '--limit', '5', '--json', '--non-interactive'], { encoding: 'utf8' }),
)
const easBuild = newestEasBuild(easList)

let ascBuild = null
let state = { inGroup: false, reviewSubmitted: false }
let groupId = null
if (easBuild) {
  const found = await asc(`/builds?filter[app]=${APP_ID}&filter[version]=${encodeURIComponent(easBuild.buildNumber)}&limit=1`)
  const b = found.data[0]
  if (b) {
    ascBuild = { id: b.id, processingState: b.attributes.processingState }
    const groups = await asc(`/apps/${APP_ID}/betaGroups?filter[name]=${encodeURIComponent(GROUP)}`)
    const group = groups.data.find(g => g.attributes.name === GROUP)
    if (!group) throw new Error(`No TestFlight group named "${GROUP}".`)
    groupId = group.id
    const inGroup = await asc(`/betaGroups/${groupId}/relationships/builds?limit=200`)
    const reviews = await asc(`/betaAppReviewSubmissions?filter[build]=${b.id}`)
    state = { inGroup: inGroup.data.some(x => x.id === b.id), reviewSubmitted: reviews.data.length > 0 }
  }
}

const step = nextStep(easBuild, ascBuild, state)
console.log(step.reason)

if (step.action === 'upload') {
  execFileSync('npx', ['eas', 'submit', '--platform', 'ios', '--profile', 'production', '--id', easBuild.id, '--non-interactive', '--wait'], { stdio: 'inherit' })
  console.log('Uploaded. The next run adds it to the testers once Apple has processed it.')
} else if (step.action === 'distribute') {
  if (!state.inGroup) {
    await asc(`/betaGroups/${groupId}/relationships/builds`, { method: 'POST', body: JSON.stringify({ data: [{ type: 'builds', id: ascBuild.id }] }) })
    console.log(`Added to "${GROUP}".`)
  }
  if (!state.reviewSubmitted) {
    try {
      await asc('/betaAppReviewSubmissions', {
        method: 'POST',
        body: JSON.stringify({ data: { type: 'betaAppReviewSubmissions', relationships: { build: { data: { type: 'builds', id: ascBuild.id } } } } }),
      })
      console.log('Sent to Beta App Review (TestFlight only).')
    } catch (e) {
      // 409: Apple doesn't need a review for this build (already approved version) or one is open.
      if (e.status !== 409) throw e
      console.log(`Beta App Review not needed or already open: ${e.message}`)
    }
  }
}
