import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { createAuth } from './auth.mjs'
import { createPilotHandler } from './pilot.mjs'

const origin = 'https://pilot.example'
const env = {
  TREE_HOLE_PILOT_ORIGIN: origin,
  GOOGLE_CLIENT_ID: 'fixture.apps.googleusercontent.com',
  OPENAI_API_KEY: 'fixture-provider-key',
  OPENAI_MODEL: 'fixture-model',
  TREE_HOLE_PILOT_CODES: 'a'.repeat(64),
}

test('verifies a Google credential and its nonce, requires invite plus session, and revokes on logout', async (t) => {
  let providerCalls = 0
  let verified = 0
  const auth = createAuth(env, { verifyGoogleToken: async (credential) => {
    verified++
    const [sub, nonce] = credential.split(':')
    return sub === 'fixture-user' ? { sub, nonce } : null
  } })
  const pilot = createPilotHandler(env, auth, { providerFetch: async (_url, req) => {
    providerCalls++
    const request = JSON.parse(req.body)
    assert.equal(request.store, false)
    assert.match(request.instructions, /one specific detail/)
    assert.equal(JSON.parse(request.input).locale, 'yue-Hant-HK')
    return Response.json({ output: [{ type: 'message', content: [{
      type: 'output_text', text: '{"reply":"你提到嗰句回覆令你唔舒服。想講多啲嗎？","immediate_danger":false}',
    }] }] })
  } })
  const server = createServer((req, res) =>
    req.url.startsWith('/api/auth/') ? auth.handle(req, res, req.url) : pilot.handle(req, res, req.url.endsWith('/access')),
  )
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const url = `http://127.0.0.1:${server.address().port}`
  const request = (path, { cookie = '', body, from = origin, invite = env.TREE_HOLE_PILOT_CODES, method = 'POST' } = {}) => fetch(url + path, {
    method, headers: { Origin: from, Cookie: cookie, Authorization: 'Bearer ' + invite, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const chat = { mode: 'listen', locale: 'yue-Hant-HK', messages: [{ role: 'user', text: '嗰句回覆令我有啲唔舒服。' }] }
  assert.equal((await request('/api/reflection', { body: chat })).status, 401)
  assert.equal((await request('/api/reflection/access')).status, 401)
  assert.equal(providerCalls, 0)

  const guest = async () => {
    const response = await request('/api/auth/session', { method: 'GET' })
    const { nonce } = await response.json()
    const header = response.headers.get('set-cookie')
    assert.match(header, /^__Host-tree-hole-nonce=.*HttpOnly.*SameSite=Lax.*Secure/)
    return { nonce, cookie: header.split(';')[0] }
  }
  const rejected = await guest()
  assert.equal((await request('/api/auth/google', {
    cookie: rejected.cookie, from: 'https://somewhere.example', body: { credential: 'fixture-user:' + rejected.nonce },
  })).status, 403)
  assert.equal(verified, 0)
  assert.equal((await request('/api/auth/google', { cookie: rejected.cookie, body: { credential: 'fixture-user:wrong' } })).status, 401)
  assert.equal((await request('/api/auth/google', {
    cookie: rejected.cookie, body: { credential: 'fixture-user:' + rejected.nonce },
  })).status, 401)

  const signedOut = await guest()
  const options = { cookie: signedOut.cookie, body: { credential: 'fixture-user:' + signedOut.nonce } }
  const signed = await request('/api/auth/google', options)
  assert.equal(signed.status, 204)
  const header = signed.headers.getSetCookie()[0]
  assert.match(header, /^__Host-tree-hole-session=.*HttpOnly.*SameSite=Lax.*Secure/)
  const cookie = header.split(';')[0]
  assert.equal((await request('/api/auth/google', options)).status, 401)
  assert.deepEqual(await (await request('/api/auth/session', { method: 'GET', cookie })).json(), { signedIn: true })
  assert.equal((await request('/api/reflection/access', { cookie, invite: 'b'.repeat(64) })).status, 401)
  assert.equal((await request('/api/reflection/access', { cookie })).status, 204)
  assert.equal((await request('/api/reflection', { cookie, body: { ...chat, locale: 'invalid' } })).status, 400)
  assert.equal((await request('/api/reflection', { cookie, body: chat })).status, 200)
  assert.equal(providerCalls, 1)
  assert.equal((await request('/api/auth/logout', { cookie })).status, 204)
  assert.equal((await request('/api/reflection', { cookie, body: chat })).status, 401)
  assert.equal(providerCalls, 1)
})

test('disables live AI without configured Google sign-in', () => {
  const auth = createAuth({ ...env, GOOGLE_CLIENT_ID: '' })
  assert.equal(createPilotHandler(env, auth).enabled, false)
})
