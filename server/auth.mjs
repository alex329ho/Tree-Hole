import { randomBytes } from 'node:crypto'
import { OAuth2Client } from 'google-auth-library'

const nonceAge = 300
const sessionAge = 8 * 60 * 60
const capacity = 1024

export function createAuth(env, { verifyGoogleToken } = {}) {
  const clientId = env.GOOGLE_CLIENT_ID?.trim()
  let origin
  try {
    const url = new URL(env.TREE_HOLE_PILOT_ORIGIN)
    const loopback = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if ((url.protocol === 'https:' || loopback) && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password) origin = url.origin
  } catch {
    // Without a configured origin the sign-in endpoints stay disabled.
  }
  const enabled = Boolean(clientId && origin)
  const secure = origin?.startsWith('https:')
  const sessionName = secure ? '__Host-tree-hole-session' : 'tree-hole-session'
  const nonceName = secure ? '__Host-tree-hole-nonce' : 'tree-hole-nonce'
  const sessions = new Map()
  const nonces = new Map()
  const client = new OAuth2Client(clientId)
  const verify = verifyGoogleToken ?? (async (credential) => {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId })
    return ticket.getPayload()
  })

  const cookieValue = (req, name) => req.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(name + '='))?.slice(name.length + 1)
  const cookie = (name, value, age) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
  const issue = (map, age, subject) => {
    const now = Date.now()
    for (const [token, session] of map) if (session.expiry <= now) map.delete(token)
    if (map.size >= capacity) return null
    const token = randomBytes(32).toString('hex')
    map.set(token, { expiry: now + age * 1000, subject })
    return token
  }
  const active = (map, token) => (map.get(token)?.expiry ?? 0) > Date.now()
  const subject = (req) => {
    const token = cookieValue(req, sessionName)
    return enabled && active(sessions, token) ? sessions.get(token).subject : undefined
  }
  const isSignedIn = (req) => subject(req) !== undefined
  function send(res, status, body) {
    res.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' })
    res.end(body === undefined ? undefined : JSON.stringify(body))
  }

  async function handle(req, res, path) {
    if (!enabled) return send(res, 503)
    if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403)
    if (path === '/api/auth/session' && req.method === 'GET') {
      if (isSignedIn(req)) return send(res, 200, { signedIn: true })
      const previous = cookieValue(req, nonceName)
      const nonce = active(nonces, previous) ? previous : issue(nonces, nonceAge)
      if (!nonce) return send(res, 503)
      res.setHeader('Set-Cookie', cookie(nonceName, nonce, nonceAge))
      return send(res, 200, { signedIn: false, clientId, nonce })
    }
    if (req.method !== 'POST' || !['/api/auth/google', '/api/auth/logout'].includes(path)) return send(res, 405)
    if (req.headers.origin !== origin) return send(res, 403)
    const previousSession = cookieValue(req, sessionName)
    const nonce = cookieValue(req, nonceName)
    if (path === '/api/auth/logout') {
      sessions.delete(previousSession)
      nonces.delete(nonce)
      res.setHeader('Set-Cookie', [cookie(sessionName, '', 0), cookie(nonceName, '', 0)])
      return send(res, 204)
    }
    if (!active(nonces, nonce)) return send(res, 401)
    // Consume the nonce before verification so concurrent callbacks cannot reuse it.
    nonces.delete(nonce)
    res.setHeader('Set-Cookie', cookie(nonceName, '', 0))
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(res, 415)
    try {
      let input = ''
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        input += chunk
        if (input.length > 12_000) {
          req.resume()
          return send(res, 413)
        }
      }
      const credential = JSON.parse(input)?.credential
      if (typeof credential !== 'string' || !credential.trim()) return send(res, 400)
      const identity = await verify(credential)
      if (typeof identity?.sub !== 'string' || !identity.sub || identity.nonce !== nonce) return send(res, 401)
      sessions.delete(previousSession)
      const session = issue(sessions, sessionAge, identity.sub)
      if (!session) return send(res, 503)
      res.setHeader('Set-Cookie', [cookie(sessionName, session, sessionAge), cookie(nonceName, '', 0)])
      return send(res, 204)
    } catch {
      return send(res, 401)
    }
  }

  return { enabled, origin, isSignedIn, subject, handle }
}
