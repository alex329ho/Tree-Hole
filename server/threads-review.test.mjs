import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createAuth } from './auth.mjs'
import { createThreadsReview } from './threads-review.mjs'

const origin = 'https://pilot.example'
const appId = '100001'
const accountId = '200001'
const secret = 'synthetic-meta-secret'
const reviews = '/api/threads/reviews'
const webhook = '/api/threads/webhook'
const eventText = 'Synthetic post stays out of storage and review.'
const top = { id: '17890000000000011', username: 'pilottester', permalink: 'https://www.threads.com/@pilottester/post/TestA' }
const nested = {
  id: '17890000000000012', username: 'pilottester', permalink: 'https://www.threads.net/@pilottester/post/TestB',
  root_post: { id: '17890000000000022' }, replied_to: { id: '17890000000000032' },
}
const event = (media, overrides) => ({
  app_id: appId, topic: 'interaction', target_id: accountId,
  values: { field: 'mentions', value: { ...media, text: eventText } }, ...overrides,
})

async function fixture(t, { sendEnabled, publish, returnedAccountId = accountId } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'tree-hole-mentions-'))
  const env = {
    GOOGLE_CLIENT_ID: 'fixture.apps.googleusercontent.com', TREE_HOLE_PILOT_ORIGIN: origin,
    THREADS_MENTIONS_ENABLED: 'true', THREADS_SEND_ENABLED: sendEnabled,
    THREADS_APP_ID: appId, THREADS_APP_SECRET: secret, THREADS_WEBHOOK_VERIFY_TOKEN: 'challenge-token',
    THREADS_ACCOUNT_ID: accountId, THREADS_ACCOUNT_HANDLE: 'treeholepilot', THREADS_ACCESS_TOKEN: 'fixture-meta-token',
    THREADS_DB_PATH: join(dir, 'mentions.sqlite'), THREADS_TESTER_HANDLES: ' PilotTester ', THREADS_OPERATOR_SUBS: 'operator',
  }
  const graphReads = []
  const writes = []
  const mentions = new Map([[top.id, top], [nested.id, nested]])
  const threadsFetch = async (url, request) => {
    assert.equal(url.origin, 'https://graph.threads.com')
    assert.equal(request.redirect, 'error')
    assert.equal(request.headers.Authorization, 'Bearer fixture-meta-token')
    assert.equal(url.href.includes('fixture-meta-token'), false)
    if (request.method === 'GET') {
      graphReads.push(url.pathname)
      if (url.pathname === '/me') return Response.json({ id: returnedAccountId, username: 'treeholepilot' })
      assert.equal(url.pathname, `/${accountId}/mentions`)
      assert.equal(url.searchParams.get('fields'), 'id,username,permalink')
      return Response.json({ data: [...mentions.values()] })
    }
    assert.equal(request.method, 'POST')
    assert.equal(url.search, '')
    writes.push([url.pathname, Object.fromEntries(request.body)])
    if (url.pathname === `/${accountId}/threads`) return Response.json({ id: '900001' })
    assert.equal(url.pathname, `/${accountId}/threads_publish`)
    return publish ? publish() : Response.json({ id: '900002' })
  }
  let server
  let url
  async function stop() {
    if (server) await new Promise((resolve) => server.close(resolve))
    server = undefined
  }
  async function start() {
    const auth = createAuth(env, { verifyGoogleToken: async (credential) => {
      const [sub, nonce] = credential.split(':')
      return { sub, nonce }
    } })
    const threads = createThreadsReview(env, auth, { threadsFetch })
    server = createServer((req, res) => req.url.startsWith('/api/auth/')
      ? auth.handle(req, res, req.url)
      : threads.handle(req, res, new URL(req.url, origin)))
    server.once('close', threads.close)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    url = `http://127.0.0.1:${server.address().port}`
  }
  t.after(async () => {
    await stop()
    await rm(dir, { recursive: true, force: true })
  })
  await start()

  function request(path, { cookie = '', body, method = 'GET', from = origin } = {}) {
    return fetch(url + path, { method, headers: { Origin: from, Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  }
  async function signIn(sub = 'operator') {
    const guest = await request('/api/auth/session')
    const { nonce } = await guest.json()
    const signIn = await request('/api/auth/google', {
      method: 'POST', cookie: guest.headers.get('set-cookie').split(';')[0], body: { credential: `${sub}:${nonce}` },
    })
    assert.equal(signIn.status, 204)
    return signIn.headers.getSetCookie()[0].split(';')[0]
  }
  function deliver(data, sign = true) {
    const body = typeof data === 'string' ? data : JSON.stringify(data)
    const digest = createHmac('sha256', secret).update(sign ? body : body + ' ').digest('hex')
    return fetch(url + webhook, { method: 'POST', headers: { 'X-Hub-Signature-256': `sha256=${digest}` }, body })
  }
  const action = (cookie, body, from) => request(reviews, { cookie, method: 'POST', body, from })
  const queue = async (cookie) => {
    const response = await request(reviews, { cookie })
    assert.equal(response.status, 200)
    return response.json()
  }
  const restart = async () => { await stop(); await start() }
  return { env, request, signIn, deliver, graphReads, writes, action, queue, restart, mentions }
}

function send(media, text, locale = 'en') {
  return { type: 'send', mediaId: media.id, targetUrl: media.permalink, text, locale }
}

test('validates Meta challenge and raw signature, filters events and stores just tester target metadata across restarts', async (t) => {
  const app = await fixture(t)
  const challenge = 'hub.mode=subscribe&hub.challenge=123456'
  assert.equal((await app.request(`${webhook}?${challenge}&hub.verify_token=incorrect`)).status, 403)
  const verify = await app.request(`${webhook}?${challenge}&hub.verify_token=challenge-token`)
  assert.equal(verify.status, 200)
  assert.equal(await verify.text(), '123456')
  assert.equal((await app.deliver(event(top), false)).status, 401)
  assert.equal((await app.deliver('{malformed')).status, 400)
  assert.equal((await app.deliver(event(top, { target_id: '200002' }))).status, 204)
  assert.equal((await app.deliver(event(top, { app_id: '100002' }))).status, 204)
  assert.equal((await app.deliver(event(top, { values: { field: 'publish', value: top } }))).status, 204)
  assert.deepEqual(app.graphReads, [])

  const own = { id: '9991', username: 'TreeHolePilot', permalink: 'https://www.threads.com/@treeholepilot/post/Self' }
  const stranger = { id: '9992', username: 'someoneelse', permalink: 'https://www.threads.com/@someoneelse/post/Test' }
  const fakeLink = { ...top, id: '9993', permalink: 'https://threads.com.evil.example/@pilottester/post/Test' }
  for (const media of [own, stranger, fakeLink]) {
    app.mentions.set(media.id, media)
    assert.equal((await app.deliver(event(media))).status, 204)
  }
  for (const res of await Promise.all([app.deliver(event(top)), app.deliver(event(top)), app.deliver(event(nested))])) {
    assert.equal(res.status, 204)
  }
  const queue = await app.queue(await app.signIn())
  assert.deepEqual(queue.items.map(({ mediaId, targetUrl }) => [mediaId, targetUrl]).sort(), [top, nested].map((item) => [item.id, item.permalink]))
  assert.equal(JSON.stringify(queue).includes(eventText), false)
  assert.equal((await readFile(app.env.THREADS_DB_PATH)).includes(eventText), false)
  await app.restart()
  const reads = app.graphReads.length
  assert.equal((await app.deliver(event(nested))).status, 204)
  assert.equal(app.graphReads.length, reads)
  assert.equal((await app.queue(await app.signIn())).items.length, 2)
  assert.deepEqual(app.writes, [])
})

test('only signed-in operators can review, and posting stays off by default', async (t) => {
  const app = await fixture(t)
  assert.equal(createThreadsReview({}, {}).enabled, false)
  assert.equal((await app.deliver(event(top))).status, 204)
  const guest = await app.request(reviews)
  assert.equal(guest.status, 401)
  const tester = await app.signIn('pilot-tester')
  assert.equal((await app.request(reviews, { cookie: tester })).status, 403)
  assert.equal((await app.action(tester, { type: 'skip', mediaId: top.id, targetUrl: top.permalink })).status, 403)
  const operator = await app.signIn()
  const { replies, sendEnabled } = await app.queue(operator)
  assert.equal(sendEnabled, false)
  assert.deepEqual(Object.keys(replies), ['en', 'zh-Hant-HK', 'yue-Hant-HK'])
  for (const reply of Object.values(replies)) {
    assert.equal(reply.endsWith(origin + '/'), true)
    assert.equal(reply.includes(top.permalink), false)
  }
  assert.match(replies['zh-Hant-HK'], /整理思緒/)
  assert.match(replies['yue-Hant-HK'], /理吓思緒/)
  assert.equal((await app.action(operator, send(top, replies.en))).status, 403)
  assert.equal((await app.action(operator, { type: 'skip', mediaId: top.id, targetUrl: top.permalink }, 'https://wrong.example')).status, 403)
  assert.equal((await app.action(operator, { type: 'skip', mediaId: top.id, targetUrl: top.permalink })).status, 200)
  assert.equal((await app.queue(operator)).items[0].status, 'skipped')
  assert.equal((await app.request('/api/auth/logout', { method: 'POST', cookie: operator })).status, 204)
  assert.equal((await app.request(reviews, { cookie: operator })).status, 401)
  await app.restart()
  assert.equal((await app.deliver(event(top))).status, 204)
  assert.equal((await app.queue(await app.signIn())).items[0].status, 'skipped')
  assert.deepEqual(app.writes, [])
})

test('accepts a retried delivery once Meta lists the exact mention', async (t) => {
  const app = await fixture(t)
  app.mentions.delete(nested.id)
  assert.equal((await app.deliver(event(nested))).status, 503)
  const cookie = await app.signIn()
  assert.deepEqual((await app.queue(cookie)).items, [])
  app.mentions.set(nested.id, nested)
  assert.equal((await app.deliver(event(nested))).status, 204)
  assert.equal((await app.queue(cookie)).items[0].mediaId, nested.id)
  assert.deepEqual(app.writes, [])
})

test('publishes under the exact nested reply once, rejecting changed targets and text', async (t) => {
  const app = await fixture(t, { sendEnabled: 'true' })
  await app.deliver(event(nested))
  const operator = await app.signIn()
  const { replies } = await app.queue(operator)
  const approve = send(nested, replies['yue-Hant-HK'], 'yue-Hant-HK')
  assert.equal((await app.action(operator, { ...approve, mediaId: nested.root_post.id })).status, 404)
  assert.equal((await app.action(operator, { ...approve, targetUrl: top.permalink })).status, 409)
  assert.equal((await app.action(operator, { ...approve, text: replies.en })).status, 409)
  assert.deepEqual(app.writes, [])
  const statuses = (await Promise.all([app.action(operator, approve), app.action(operator, approve)])).map((res) => res.status)
  assert.deepEqual(statuses.sort(), [200, 409])
  assert.deepEqual(app.writes, [
    [`/${accountId}/threads`, { media_type: 'TEXT', reply_to_id: nested.id, text: approve.text }],
    [`/${accountId}/threads_publish`, { creation_id: '900001' }],
  ])
  await app.restart()
  assert.equal((await app.deliver(event(nested))).status, 204)
  const newOperator = await app.signIn()
  assert.deepEqual((await app.queue(newOperator)).items[0], { mediaId: nested.id, targetUrl: nested.permalink, status: 'sent', publishedId: '900002' })
  assert.equal((await app.action(newOperator, approve)).status, 409)
  assert.equal(app.writes.length, 2)
})

test('does not fall back to a parent when the exact reply is no longer available', async (t) => {
  const app = await fixture(t, { sendEnabled: 'true' })
  await app.deliver(event(nested))
  app.mentions.delete(nested.id)
  app.mentions.set(nested.root_post.id, { ...top, id: nested.root_post.id })
  const cookie = await app.signIn()
  const { replies } = await app.queue(cookie)
  const res = await app.action(cookie, send(nested, replies.en))
  assert.equal(res.status, 409)
  assert.deepEqual(await res.json(), { status: 'unavailable' })
  assert.equal((await app.queue(cookie)).items[0].status, 'unavailable')
  assert.deepEqual(app.writes, [])
})

test('blocks a write if the token belongs to a different Threads account', async (t) => {
  const app = await fixture(t, { sendEnabled: 'true', returnedAccountId: '2222' })
  await app.deliver(event(top))
  const cookie = await app.signIn()
  const { replies } = await app.queue(cookie)
  assert.equal((await app.action(cookie, send(top, replies.en))).status, 503)
  assert.equal((await app.queue(cookie)).items[0].status, 'pending')
  assert.deepEqual(app.writes, [])
})

for (const [failure, publish] of [
  ['HTTP failure', () => Response.json({ error: { message: 'synthetic publish failure' } }, { status: 500 })],
  ['lost response', () => { throw new DOMException('Timed out', 'TimeoutError') }],
  ['missing published ID', () => Response.json({})],
]) {
  test(`keeps ${failure} locked for manual verification across restarts`, async (t) => {
    const app = await fixture(t, { sendEnabled: 'true', publish })
    await app.deliver(event(top))
    const cookie = await app.signIn()
    const { replies } = await app.queue(cookie)
    const approve = send(top, replies.en)
    const result = await app.action(cookie, approve)
    assert.equal(result.status, 502)
    assert.deepEqual(await result.json(), { status: 'failed' })
    assert.equal(app.writes[0][1].reply_to_id, top.id)
    await app.restart()
    const newCookie = await app.signIn()
    assert.equal((await app.deliver(event(top))).status, 204)
    assert.equal((await app.action(newCookie, approve)).status, 409)
    assert.equal((await app.queue(newCookie)).items[0].status, 'failed')
    assert.equal(app.writes.length, 2)
  })
}
