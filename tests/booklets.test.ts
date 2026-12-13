import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { getExam } from '../src/corpus/catalog'
import { booklets } from '../src/routes/booklets'

test('the booklet route delegates local downloads, checks integrity, and uses IPA on Cloudflare', async t => {
  const exam = getExam('a2:2025:spring')!
  const path = `/booklets/${exam.id}/${exam.version}`
  const localBindings = { APP_ENV: 'local', LOCAL_BOOKLET_PORT: '18787' }
  const download = t.mock.method(globalThis, 'fetch', async () => new Response('%PDF-1.4 wrong file'))

  const local = await booklets.request(path, {}, localBindings)
  assert.equal(local.status, 502)
  assert.equal(download.mock.calls[0].arguments[0], `http://127.0.0.1:18787${path}`)

  const cloud = await booklets.request(path, {}, { ...localBindings, APP_ENV: 'cloudflare' })
  assert.equal(cloud.status, 502)
  assert.equal(download.mock.calls[1].arguments[0], exam.questions.url)

  assert.equal((await booklets.request(`/booklets/${exam.id}/unknown-version`, {}, localBindings)).status, 404)
  assert.equal(download.mock.callCount(), 2)
})

test('reuse only verified PDFs, evicting least recently used files at the byte limit', async t => {
  const exam = getExam('a2:2025:spring')!
  const path = `/booklets/${exam.id}/${exam.version}`
  const original = exam.questions.sha256
  t.after(() => { exam.questions.sha256 = original })
  let payload = new Uint8Array(1)
  const download = t.mock.method(globalThis, 'fetch', async () => new Response(payload))
  const request = () => booklets.request(path, {}, { APP_ENV: 'cloudflare' })
  const load = async (byte: number) => {
    payload = new Uint8Array(6_000_000).fill(byte)
    exam.questions.sha256 = createHash('sha256').update(payload).digest('hex')
    const result = await request()
    assert.equal(result.status, 200)
    assert.equal(result.headers.get('Cache-Control'), 'private, max-age=86400')
    assert.deepEqual(new Uint8Array(await result.arrayBuffer()), payload)
  }
  assert.equal((await request()).status, 502)
  await load(1)
  await load(2)
  await load(1)
  assert.equal(download.mock.callCount(), 3)
  await load(3)
  await load(1)
  assert.equal(download.mock.callCount(), 4)
  await load(2)
  assert.equal(download.mock.callCount(), 5)
})
