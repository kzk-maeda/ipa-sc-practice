import { Hono } from 'hono'
import type { AppEnv } from '../auth/access'
import { getExam } from '../corpus/catalog'
import { afternoonDocument } from '../corpus/afternoon'

const maxSize = 8_000_000
const booklets = new Hono<AppEnv>()

booklets.get('/booklet-scan.js', c => c.env.ASSETS.fetch(c.req.raw))
booklets.get('/booklet-ocr.js', async c => {
  // The application page keeps its original policy. Only this worker runs WASM.
  const asset = await c.env.ASSETS.fetch(c.req.raw)
  const worker = new Response(asset.body, asset)
  worker.headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'")
  return worker
})
booklets.get('/vendor/ocr/*', async c => {
  const asset = await c.env.ASSETS.fetch(c.req.raw)
  const response = new Response(asset.body, asset)
  if (asset.ok) response.headers.set('Cache-Control', 'private, max-age=86400')
  return response
})

async function readPdf(response: Response) {
  if (!response.ok || !response.body || Number(response.headers.get('Content-Length')) > maxSize) {
    await response.body?.cancel()
    return null
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxSize) return null
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  const pdf = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    pdf.set(chunk, offset)
    offset += chunk.byteLength
  }
  return pdf
}

// Only public, checksum-verified IPA files can be reused within this process or
// Worker isolate. Never share requests, in-flight fetches or response streams.
const cacheLimit = 16_000_000
const verified = new Map<string, Uint8Array<ArrayBuffer>>()
let cachedBytes = 0

async function verifiedPdf(url: string, expected: string) {
  const hit = verified.get(expected)
  if (hit) {
    verified.delete(expected)
    verified.set(expected, hit)
    return hit
  }
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000) })
  const pdf = await readPdf(response)
  if (!pdf) return null
  const digest = await crypto.subtle.digest('SHA-256', pdf)
  const sha256 = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
  if (sha256 !== expected) return null

  // A concurrent download might have populated the same entry in the meantime.
  if (!verified.has(expected)) {
    for (const [key, bytes] of verified) {
      if (cachedBytes + pdf.byteLength <= cacheLimit) break
      verified.delete(key)
      cachedBytes -= bytes.byteLength
    }
    verified.set(expected, pdf)
    cachedBytes += pdf.byteLength
  }
  return pdf
}

booklets.get('/booklets/:form/:version', async c => {
  const { form, version } = c.req.param()
  const document = getExam(form, version)?.questions ?? afternoonDocument(form, version)
  if (!document) return c.notFound()
  const localPort = c.env.APP_ENV === 'local' ? Number(c.env.LOCAL_BOOKLET_PORT) : 0
  const url = localPort > 0 ? `http://127.0.0.1:${localPort}/booklets/${form}/${version}` : document.url
  try {
    const pdf = await verifiedPdf(url, document.sha256)
    if (pdf) {
      c.header('Content-Type', 'application/pdf')
      c.header('Content-Disposition', 'inline')
      c.header('Content-Security-Policy', "frame-ancestors 'self'")
      c.header('Cache-Control', 'private, max-age=86400')
      return c.body(pdf.slice())
    }
  } catch (error) {
    console.warn('Official booklet fetch failed', form, error instanceof Error ? error.name : '')
  }
  return c.text('問題冊子を取得できませんでした。IPAの原本を開いてください。', 502)
})

export { booklets }
