
import { createServer } from 'node:http'
import { readFile, realpath, stat } from 'node:fs/promises'
import { extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import contract from '../src/features/ai/ollamaContract.json' with { type: 'json' }
import prompts from '../src/features/ai/ollamaPrompts.json' with { type: 'json' }

const systemPrompts = Object.fromEntries(['small', 'turtle', 'dream'].map((task) =>
  [[prompts.common, prompts[task]].join('\n\n'), task]))

const host = '127.0.0.1'
const port = 4175
const ollamaChat = 'http://127.0.0.1:11434/api/chat'
const maxBody = 64 * 1024
const defaultRoot = fileURLToPath(new URL('../dist-private/', import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

function readBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    if (Number(req.headers['content-length']) > maxBody) {
      req.resume()
      rejectBody(413)
      return
    }
    let total = 0
    const chunks = []
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > maxBody) {
        chunks.length = 0
        rejectBody(413)
      } else {
        chunks.push(chunk)
      }
    })
    req.on('end', () => {
      if (total > maxBody) return
      try { resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
      catch { rejectBody(400) }
    })
    req.on('error', rejectBody)
    req.on('aborted', () => rejectBody(400))
  })
}

function generationBody(body) {
  if (!body || body.model !== contract.model || body.stream !== false || body.think !== false
    || !Array.isArray(body.messages) || body.messages.length !== 2
    || !body.messages.every((message, index) => message && message.role === ['system', 'user'][index]
      && typeof message.content === 'string' && message.content.trim())) return
  const paragraphs = contract.format.properties.paragraphs
  const dreamFormat = { ...contract.format, properties: { paragraphs: { ...paragraphs, maxItems: 1 } } }
  const task = Object.hasOwn(systemPrompts, body.messages[0].content) ? systemPrompts[body.messages[0].content] : undefined
  if (!task || !isDeepStrictEqual(body.format, task === 'dream' ? dreamFormat : contract.format)) return
  return {
    model: contract.model,
    stream: false,
    think: false,
    format: body.format,
    messages: body.messages.map(({ role, content }) => ({ role, content })),
  }
}

export function createPrivateServer({ root = defaultRoot, generate = fetch, timeoutMs = 85_000 } = {}) {

  const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    let url
    try { url = new URL(req.url, `http://${host}`) }
    catch { return json(res, 400, { error: 'Invalid request path' }) }
    if (url.pathname === contract.path) {
      if (req.method !== 'POST' || url.search) {
        if (req.method !== 'POST') res.setHeader('Allow', 'POST')
        return json(res, req.method !== 'POST' ? 405 : 404, { error: 'Unsupported request' })
      }
      if (['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])
        || req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return json(res, 403, { error: 'Same-origin JSON required' })
      }

      let body
      try { body = generationBody(await readBody(req)) }
      catch (error) {
        if (!res.destroyed) json(res, error === 413 ? 413 : 400, { error: 'Invalid request body' })
        return
      }
      if (!body) return json(res, 400, { error: 'Unsupported generation payload' })
      const client = new AbortController()
      res.once('close', () => client.abort())
      const timeout = AbortSignal.timeout(timeoutMs)
      try {
        const upstream = await generate(ollamaChat, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.any([timeout, client.signal]),
          redirect: 'error',
        })
        if (!upstream.ok) return json(res, 502, { error: 'Ollama unavailable' })
        const { message } = await upstream.json()
        if (typeof message?.content !== 'string') return json(res, 502, { error: 'Invalid Ollama response' })
        return json(res, 200, { message: { content: message.content } })
      } catch {
        if (!res.destroyed) json(res, timeout.aborted ? 504 : 502, { error: timeout.aborted ? 'Ollama timed out' : 'Ollama unavailable' })
        return
      }
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 404, { error: 'Not found' })
    try {
      const filename = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)
      const type = types[extname(filename)]
      if (!type || filename.includes('\\') || filename.includes(':')) return json(res, 404, { error: 'Not found' })
      const base = await realpath(root)
      const candidate = await realpath(join(base, filename))
      const local = relative(base, candidate)
      if (!local || local === '..' || local.startsWith(`..${sep}`) || resolve(base, local) !== candidate
        || !(await stat(candidate)).isFile()) return json(res, 404, { error: 'Not found' })
      const data = await readFile(candidate)
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Content-Length': data.length })
      res.end(req.method === 'HEAD' ? undefined : data)
    } catch {
      json(res, 404, { error: 'Not found' })
    }
  })
  return server
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await stat(join(defaultRoot, 'index.html'))
    createPrivateServer().listen(port, host, () => console.log(`Bright Idea private: http://${host}:${port}`))
  } catch {
    console.error('Private build missing. Run npm.cmd run build:private first.')
    process.exitCode = 1
  }
}
