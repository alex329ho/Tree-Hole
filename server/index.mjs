import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createAuth } from './auth.mjs'
import { createPilotHandler } from './pilot.mjs'
import { createThreadsReview } from './threads-review.mjs'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

export async function createTreeHoleServer(env = process.env, options) {
  const auth = createAuth(env, options)
  const pilot = createPilotHandler(env, auth, options)
  const index = await readFile(join(dist, 'index.html'), 'utf8')
  const threads = createThreadsReview(env, auth, options)
  const controls = [
    auth.enabled && '<meta name="tree-hole-google" content="available" />',
    pilot.enabled && '<meta name="tree-hole-pilot" content="available" />',
    threads.enabled && '<meta name="tree-hole-threads-review" content="available" />',
  ].filter(Boolean).join('\n')
  const html = index.replace('</head>', controls + '\n  </head>')

  const server = createServer({ headersTimeout: 10_000, requestTimeout: 15_000 }, async (request, response) => {
    response.setHeader('Referrer-Policy', 'same-origin')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    const gis = auth.enabled ? ' https://accounts.google.com/gsi/' : ''
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
    response.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'self'${gis}; style-src 'self'${gis}; img-src 'self' data:; font-src 'self'; connect-src 'self' blob:${gis}; frame-src 'self'${gis}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`)
    try {
      const url = new URL(request.url, 'http://localhost')
      const { pathname } = url
      if (pathname.startsWith('/api/threads/')) {
        if (threads.enabled) await threads.handle(request, response, url)
        else response.writeHead(404).end()
        return
      }
      if (pathname.startsWith('/api/auth/')) {
        await auth.handle(request, response, pathname)
        return
      }
      if (pathname === '/api/reflection' || pathname === '/api/reflection/access') {
        await pilot.handle(request, response, pathname.endsWith('/access'))
        return
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405).end()
        return
      }
      if (pathname === '/' || pathname === '/index.html') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        response.end(request.method === 'HEAD' ? undefined : html)
        return
      }
      const type = mimeTypes[extname(pathname)]
      if (type && (pathname === '/tree-hole.svg' || /^\/assets\/[\w.-]+$/.test(pathname))) {
        const asset = await readFile(join(dist, pathname))
        response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' })
        response.end(request.method === 'HEAD' ? undefined : asset)
        return
      }
      response.writeHead(404).end()
    } catch {
      if (!response.headersSent && !response.destroyed) response.writeHead(404).end()
    }
  })
  if (threads.enabled) server.once('close', threads.close)
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8787)
  const server = await createTreeHoleServer()
  server.listen(port, process.env.HOST ?? '127.0.0.1', () => {
    console.log(`Tree Hole is listening on port ${port}.`)
  })
}
