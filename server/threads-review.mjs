import { createHmac, timingSafeEqual } from 'node:crypto'
import { closeSync, openSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createThreadsClient, isMediaId } from './threads-meta.mjs'

const templates = {
  en: 'Thanks for tagging Tree Hole. If you’d like to pause and reflect, check in here:',
  'zh-Hant-HK': '謝謝你標註 Tree Hole。想停一停、整理思緒的話，可以來這裡寫幾句：',
  'yue-Hant-HK': '多謝你標註 Tree Hole。想停一停、理吓思緒，可以入嚟寫幾句：',
}
const reviewPath = '/api/threads/reviews'
const webhookPath = '/api/threads/webhook'
const handlePattern = /^[a-z0-9._]{1,30}$/
const splitList = (value) => (value ?? '').split(',').map((item) => item.trim()).filter(Boolean)

function matches(left, right) {
  const a = Buffer.from(left ?? '')
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

function publicTarget(item, testerHandles, accountHandle) {
  const username = typeof item?.username === 'string' ? item.username.toLowerCase() : ''
  if (!testerHandles.has(username) || username === accountHandle || typeof item.permalink !== 'string') return null
  const match = /^https:\/\/(?:www\.)?threads\.(?:com|net)\/@([a-z0-9._]{1,30})\/post\/[a-z0-9_-]+\/?$/i.exec(item.permalink)
  return match?.[1].toLowerCase() === username ? item.permalink : null
}

function answer(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': type })
  res.end(type.startsWith('text/plain') ? data : JSON.stringify(data))
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > 65_536) {
      req.resume()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export function createThreadsReview(env, auth, { threadsFetch = fetch } = {}) {
  if (env.THREADS_MENTIONS_ENABLED !== 'true') return { enabled: false }

  const appId = env.THREADS_APP_ID?.trim()
  const appSecret = env.THREADS_APP_SECRET?.trim()
  const verifyToken = env.THREADS_WEBHOOK_VERIFY_TOKEN?.trim()
  const accountId = env.THREADS_ACCOUNT_ID?.trim()
  const accountHandle = env.THREADS_ACCOUNT_HANDLE?.trim().toLowerCase()
  const accessToken = env.THREADS_ACCESS_TOKEN?.trim()
  const dbPath = env.THREADS_DB_PATH?.trim()
  const testerHandles = new Set(splitList(env.THREADS_TESTER_HANDLES).map((item) => item.toLowerCase()))
  const operators = new Set(splitList(env.THREADS_OPERATOR_SUBS))
  if (!auth.enabled || !auth.origin.startsWith('https:') || !isMediaId(appId) || !appSecret || !verifyToken ||
      !isMediaId(accountId) || !handlePattern.test(accountHandle ?? '') || !accessToken || !dbPath || !isAbsolute(dbPath) ||
      !testerHandles.size || [...testerHandles].some((item) => !handlePattern.test(item)) || !operators.size) {
    throw new Error('Threads review requires HTTPS Google sign-in and all mention settings in THREADS.md')
  }

  const sendEnabled = env.THREADS_SEND_ENABLED === 'true'
  const replies = Object.fromEntries(Object.entries(templates).map(([locale, text]) => [locale, `${text} ${auth.origin}/`]))
  const meta = createThreadsClient({ accountId, accountHandle, accessToken, fetcher: threadsFetch })
  closeSync(openSync(dbPath, 'a', 0o600))
  const db = new DatabaseSync(dbPath)
  db.exec(`PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS mentions (
      mediaId TEXT PRIMARY KEY, targetUrl TEXT NOT NULL, receivedAt INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', containerId TEXT, publishedId TEXT
    ) STRICT`)
  const find = db.prepare('SELECT * FROM mentions WHERE mediaId = ?')
  const insert = db.prepare('INSERT OR IGNORE INTO mentions (mediaId, targetUrl, receivedAt) VALUES (?, ?, ?)')
  const list = db.prepare(`SELECT mediaId, targetUrl, status, publishedId FROM mentions
    ORDER BY (status = 'pending') DESC, receivedAt DESC, mediaId DESC LIMIT 100`)
  const decide = db.prepare("UPDATE mentions SET status = ? WHERE mediaId = ? AND status = 'pending'")
  const saveContainer = db.prepare('UPDATE mentions SET containerId = ? WHERE mediaId = ?')
  const complete = db.prepare('UPDATE mentions SET status = ?, publishedId = ? WHERE mediaId = ?')

  async function webhook(req, res, query) {
    if (req.method === 'GET') {
      if (query.get('hub.mode') !== 'subscribe' || !matches(query.get('hub.verify_token'), verifyToken)) return answer(res, 403)
      const challenge = query.get('hub.challenge')
      if (!challenge || challenge.length > 256) return answer(res, 400)
      return answer(res, 200, challenge, 'text/plain; charset=utf-8')
    }
    if (req.method !== 'POST') return answer(res, 405)
    const signature = req.headers['x-hub-signature-256']
    if (typeof signature !== 'string' || !/^sha256=[a-f0-9]{64}$/.test(signature)) return answer(res, 401)
    const raw = await readBody(req)
    if (!raw) return answer(res, 413)
    const digest = createHmac('sha256', appSecret).update(raw).digest('hex')
    if (!matches(signature, `sha256=${digest}`)) return answer(res, 401)

    let event
    try { event = JSON.parse(raw) } catch { return answer(res, 400) }
    const mediaId = event?.values?.value?.id
    if (event?.app_id !== appId || event.topic !== 'interaction' || event.target_id !== accountId ||
        event.values?.field !== 'mentions' || !isMediaId(mediaId) || find.get(mediaId)) return answer(res, 204)
    const mention = await meta.findMention(mediaId)
    // A delivery can arrive before Meta lists the mention. Let Meta retry the read.
    if (!mention) return answer(res, 503)
    const url = publicTarget(mention, testerHandles, accountHandle)
    if (url) insert.run(mediaId, url, Date.now())
    return answer(res, 204)
  }

  async function review(req, res) {
    if (req.headers['sec-fetch-site'] === 'cross-site') return answer(res, 403)
    if (!auth.isSignedIn(req)) return answer(res, 401)
    if (!operators.has(auth.subject(req))) return answer(res, 403)
    if (req.method === 'GET') return answer(res, 200, { items: list.all(), replies, sendEnabled })
    if (req.method !== 'POST') return answer(res, 405)
    if (req.headers.origin !== auth.origin) return answer(res, 403)
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return answer(res, 415)
    const raw = await readBody(req)
    if (!raw) return answer(res, 413)
    let action
    try { action = JSON.parse(raw) } catch { return answer(res, 400) }
    if (!isMediaId(action?.mediaId)) return answer(res, 400)
    const { mediaId } = action
    const row = find.get(mediaId)
    if (!row) return answer(res, 404)
    if (row.status !== 'pending') return answer(res, 409, { status: row.status })
    if (action.targetUrl !== row.targetUrl) return answer(res, 409, { status: 'preview-mismatch' })
    if (action.type === 'skip') {
      decide.run('skipped', mediaId)
      return answer(res, 200, { status: 'skipped' })
    }
    if (action.type !== 'send') return answer(res, 400)
    if (!sendEnabled) return answer(res, 403, { status: 'send-disabled' })
    if (typeof action.locale !== 'string' || !Object.hasOwn(replies, action.locale) || action.text !== replies[action.locale]) {
      return answer(res, 409, { status: 'preview-mismatch' })
    }
    const currentTarget = publicTarget(await meta.findMention(mediaId), testerHandles, accountHandle)
    if (currentTarget === row.targetUrl) await meta.verifyAccount()
    if (!operators.has(auth.subject(req))) return answer(res, 401)
    if (currentTarget !== row.targetUrl) {
      if (!decide.run('unavailable', mediaId).changes) return answer(res, 409, { status: find.get(mediaId).status })
      return answer(res, 409, { status: 'unavailable' })
    }
    if (!decide.run('sending', mediaId).changes) return answer(res, 409, { status: find.get(mediaId).status })
    try {
      const containerId = await meta.createReply(mediaId, replies[action.locale])
      saveContainer.run(containerId, mediaId)
      const publishedId = await meta.publishReply(containerId)
      complete.run('sent', publishedId, mediaId)
      return answer(res, 200, { status: 'sent' })
    } catch {
      // A rejected or lost response can follow a successful write. Never retry automatically.
      complete.run('failed', null, mediaId)
      return answer(res, 502, { status: 'failed' })
    }
  }

  async function handle(req, res, url) {
    try {
      if (url.pathname === webhookPath) return await webhook(req, res, url.searchParams)
      if (url.pathname === reviewPath) return await review(req, res)
      return answer(res, 404)
    } catch {
      if (!res.headersSent && !res.destroyed) return answer(res, 503)
    }
  }

  return { enabled: true, handle, close: () => db.close() }
}
