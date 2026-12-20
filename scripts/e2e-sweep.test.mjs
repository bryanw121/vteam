import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'

/**
 * A stand-in for beta: signs in only through login-with-username, refuses what beta refuses
 * clients, and records the deletes. From Oct 28 to Dec 19 2026 the sweep resolved the account's
 * email itself, which beta refuses, so it never deleted anything.
 */
async function sweep({ login = 200 } = {}) {
  const deletes = []
  const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated' }
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })}.c2ln`
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)) }
    req.resume()
    if (url.pathname === '/functions/v1/login-with-username') return login === 200 ? send(200, { access_token: token, refresh_token: 'r' }) : send(login, { error: 'no' })
    if (url.pathname === '/auth/v1/user') return send(200, user)
    if (url.pathname === '/auth/v1/logout') return send(204, {})
    if (url.pathname === '/rest/v1/events' && req.method === 'DELETE' && req.headers.authorization === `Bearer ${token}`) {
      deletes.push(Object.fromEntries(url.searchParams))
      return send(200, [{ id: 'x' }])
    }
    return send(403, { message: `permission denied for ${url.pathname}` })
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const child = spawn(process.execPath, ['e2e/sweep.mjs'], {
    env: {
      PATH: process.env.PATH, GITHUB_ACTIONS: 'true', E2E_RUN_TAG: 'r1-1', E2E_USERNAME: 'u', E2E_PASSWORD: 'p',
      EXPO_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${server.address().port}`, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon',
    },
  })
  let out = ''
  child.stdout.on('data', d => { out += d })
  child.stderr.on('data', d => { out += d })
  const code = await new Promise(r => child.on('close', r))
  server.close()
  return { code, out, deletes, userId: user.id }
}

test('signs in as the app does and deletes only this account\'s games: this run\'s, and stale ones', async () => {
  const { code, out, deletes, userId } = await sweep()
  assert.equal(code, 0, out)
  assert.ok(deletes.every(d => d.created_by === `eq.${userId}` && d.title.startsWith('like.[e2e')))
  const titles = deletes.map(d => d.title)
  for (const p of ['e2e', 'e2e-ns', 'e2e-wx', 'e2e-bring']) assert.ok(titles.includes(`like.[${p} r1-1]%`), `${p}: ${titles}`)
  // Another shard of the same run may still be using these.
  assert.ok(!titles.some(t => t.includes('e2e-scroll')))
  // Anything wider than this run's tag must have an age limit.
  for (const d of deletes.filter(d => !d.title.includes('r1-1'))) assert.match(d.created_at ?? '', /^lt\./)
  assert.match(out, /removed 5 leftover/)
})

test('a sweep that fails says so as a warning on the run', async () => {
  const { code, out, deletes } = await sweep({ login: 401 })
  assert.equal(code, 1)
  assert.equal(deletes.length, 0)
  assert.match(out, /::warning title=Leftover e2e games not deleted::.*sign-in failed: 401/)
})
