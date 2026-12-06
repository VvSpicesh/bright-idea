
/* @vitest-environment node */
import { once } from 'node:events'
import { mkdtemp, mkdir, rmdir, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import contract from '../src/features/ai/ollamaContract.json' with { type: 'json' }
import prompts from '../src/features/ai/ollamaPrompts.json' with { type: 'json' }
import viteConfig from '../vite.config.ts'
import { createPrivateServer } from './private.mjs'

let root
let server
let base
let generate

const payload = {
  model: contract.model,
  stream: false,
  think: false,
  format: contract.format,
  messages: [{ role: 'system', content: [prompts.common, prompts.small].join('\n\n') }, { role: 'user', content: '项目怎样推进？' }],
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'bright-private-'))
  await mkdir(join(root, 'assets'))
  await writeFile(join(root, 'index.html'), '<script src="/assets/app.js"></script>')
  await writeFile(join(root, 'assets', 'app.js'), 'export {}')
  await writeFile(join(root, 'manifest.webmanifest'), '{"start_url":"/","scope":"/"}')
  generate = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: { content: '{"paragraphs":["正文"]}' } })))
  server = createPrivateServer({ root, generate, timeoutMs: 250 })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = `http://127.0.0.1:${server.address().port}`
})

afterEach(async () => {
  await new Promise((done) => {
    server.close(done)
    server.closeAllConnections()
  })
  await unlink(join(root, 'assets', 'app.js'))
  await unlink(join(root, 'index.html'))
  await unlink(join(root, 'manifest.webmanifest'))
  await rmdir(join(root, 'assets'))
  await rmdir(root)
})

const post = (body, path = contract.path, headers = {}) => fetch(base + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

it('private and Pages builds use separate bases, output paths and PWA navigation settings', () => {
  const privateConfig = viteConfig({ mode: 'private', command: 'build' })
  const pagesConfig = viteConfig({ mode: 'production', command: 'build' })
  expect([privateConfig.base, privateConfig.build.outDir]).toEqual(['/', 'dist-private'])
  expect([pagesConfig.base, pagesConfig.build.outDir]).toEqual(['/bright-idea/', 'dist'])
})

it('serves repeated root navigation, hashed assets, and the root manifest with correct MIME types', async () => {
  for (const path of ['/', '/?reload=1']) {
    const page = await fetch(base + path)
    expect(page.headers.get('cache-control')).toBe('no-store')
    expect(await page.text()).toContain('/assets/app.js')
  }
  expect((await fetch(base + '/assets/app.js')).headers.get('content-type')).toContain('javascript')
  const manifest = await fetch(base + '/manifest.webmanifest')
  expect(manifest.headers.get('content-type')).toBe('application/manifest+json')
  expect(await manifest.json()).toEqual({ start_url: '/', scope: '/' })
  expect((await fetch(base + '/missing.js')).status).toBe(404)
  expect(generate).not.toHaveBeenCalled()
})

it.each(['small', 'turtle', 'dream'])('only forwards the permitted generation contract for %s', async (task) => {
  const format = structuredClone(contract.format)
  if (task === 'dream') format.properties.paragraphs.maxItems = 1
  const messages = [{ role: 'system', content: [prompts.common, prompts[task]].join('\n\n') }, payload.messages[1]]
  const response = await post({ ...payload, format, messages })
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ message: { content: '{"paragraphs":["正文"]}' } })
  const [url, options] = generate.mock.lastCall
  expect(url).toBe('http://127.0.0.1:11434/api/chat')
  expect(JSON.parse(options.body)).toEqual({ ...payload, format, messages })
})

it('rejects oversized input, cross-origin browser submissions, unsupported models and other Ollama routes', async () => {
  expect((await post({ ...payload, messages: [payload.messages[0], { role: 'user', content: 'x'.repeat(70_000) }] })).status).toBe(413)
  expect((await post(payload, contract.path, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403)
  expect((await post({ ...payload, model: 'another-model' })).status).toBe(400)
  expect((await post({ ...payload, messages: [{ role: 'system', content: 'unrelated' }, payload.messages[1]] })).status).toBe(400)
  expect((await post(payload, '/__local_ai/api/pull')).status).toBe(404)
  expect((await fetch(base + contract.path)).status).toBe(405)
  expect(generate).not.toHaveBeenCalled()
})

it('reports Ollama unavailability and aborts generation on timeout', async () => {
  generate.mockResolvedValueOnce(new Response(null, { status: 503 }))
  expect((await post(payload)).status).toBe(502)
  generate.mockImplementationOnce((_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  }))
  expect((await post(payload)).status).toBe(504)
  expect(generate.mock.lastCall[1].signal.aborted).toBe(true)
})
