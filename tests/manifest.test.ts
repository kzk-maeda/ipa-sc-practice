import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { app } from '../src/index'

test('authenticated pages can load the standalone manifest and home screen icons', async () => {
  const env = {
    APP_ENV: 'local',
    DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) },
    ASSETS: { fetch: async (request: Request) =>
      new Response(new Uint8Array(await readFile('public' + new URL(request.url).pathname))) },
  }
  const page = await app.request('/catalog', {}, env)
  assert.equal(page.status, 200)
  assert.equal(page.headers.get('Cache-Control'), 'private, no-store')
  assert.match(page.headers.get('Content-Security-Policy') ?? '', /manifest-src 'self'/)
  const html = await page.text()
  assert.match(html, /rel="manifest" href="\/manifest.webmanifest" crossorigin="use-credentials"/)
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\/icons\/sc-180.png"/)

  const manifest = await app.request('/manifest.webmanifest', {}, env)
  assert.equal(manifest.status, 200)
  const { start_url, display, icons } = await manifest.json<{
    start_url: string; display: string; icons: { src: string; sizes: string }[]
  }>()
  assert.equal(start_url, '/')
  assert.equal(display, 'standalone')
  for (const size of ['192x192', '512x512']) assert.ok(icons.some(icon => icon.sizes === size))
  for (const { src, sizes } of [...icons, { src: '/icons/sc-180.png', sizes: '180x180' }]) {
    const response = await app.request(src, {}, env)
    assert.equal(response.status, 200)
    const png = Buffer.from(await response.arrayBuffer())
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sizes)
  }

  const cloud = {
    ...env, APP_ENV: 'cloudflare', APP_HOSTNAME: 'practice.example.com',
    CF_ACCESS_ISSUER: 'https://test-team.cloudflareaccess.com', CF_ACCESS_AUD: 'a'.repeat(64),
  }
  for (const path of ['/manifest.webmanifest', '/icons/sc-180.png']) {
    assert.equal((await app.request('https://practice.example.com' + path, {}, cloud)).status, 403)
  }
})
