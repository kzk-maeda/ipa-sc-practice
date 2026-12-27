import test from 'node:test'
import assert from 'node:assert/strict'
import { app } from '../src/index'
import { registerWords } from '../src/vocabulary/store'
import { lru } from './word-storage'
import { database } from './ai-database'

test('manual card, study, edit, filters, exports and deletion work over HTTP', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const env = { APP_ENV: 'local', DB: db, ASSETS: { fetch: async () => new Response() } }
  const get = (path: string) => app.request('http://localhost' + path, {}, env)
  const post = (path: string, data: Record<string, string>) => app.request('http://localhost' + path,
    { method: 'POST', headers: { Origin: 'http://localhost' }, body: new URLSearchParams(data) }, env)
  const data = { requestId: crypto.randomUUID(), term: '=TEST()', sense: '', full_name: '', category: 'unclassified',
    importance: '2', definition: 'test', tip: '' }
  assert.equal((await post('/words', data)).status, 303)
  assert.match((await post('/words', { ...data, requestId: crypto.randomUUID() })).headers.get('location')!, /known/)
  assert.equal((await post('/words', { ...data, term: 'other' })).status, 409)
  const path = '/words/' + sqlite.prepare('SELECT id FROM word_cards').get()!.id
  assert.match(await (await get('/words/study')).text(), /TEST/)
  assert.match(await (await get('/words/history')).text(), /まだ評価/)
  const review = { revision: '1', rating: '3', event: crypto.randomUUID() }
  assert.equal((await post(path + '/reviews', review)).status, 303)
  assert.equal((await post(path + '/reviews', review)).status, 303)
  assert.equal((await post(path + '/reviews', { ...review, event: crypto.randomUUID() })).status, 409)
  assert.doesNotMatch(await (await get('/words?state=due')).text(), /TEST/)
  assert.match(await (await get('/words?state=waiting&q=test')).text(), /TEST/)
  assert.equal((await post(path + '/edit', { ...data, revision: '2', definition: '<更新>' })).status, 303)
  assert.match(await (await get(path)).text(), /&lt;更新&gt;/)
  assert.equal((await post(path + '/delete', { revision: '2' })).status, 409)
  const json = await (await get('/words/export/json')).text()
  assert.equal(JSON.parse(json).reviews.length, 1)
  assert.doesNotMatch(json, /local-learner|session_id|generation_id/)
  assert.match(await (await get('/words/export/csv')).text(), /'=TEST/)
  assert.equal((await post(path + '/delete', { revision: '3' })).status, 303)
  assert.equal((await get(path)).status, 404)
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM word_reviews').get()!.n, 0)
})

test('genre sections include unclassified cards and link large groups to the filtered list', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const env = { APP_ENV: 'local', DB: db, ASSETS: { fetch: async () => new Response() } }
  const get = async (path: string) => (await app.request('http://localhost' + path, {}, env)).text()
  assert.match(await get('/words/genres'), /単語を登録すると/)
  await registerWords(db, 'other', 'private', [{ ...lru, term: 'Private' }], Date.now())
  await registerWords(db, 'local-learner', 'groups', [
    ...Array.from({ length: 9 }, (_, i) => ({ ...lru, term: 'Term' + i })),
    { ...lru, term: 'Undecided', category: 'unclassified', definition: '' },
    { ...lru, term: 'RA', category: 'auth_crypto', sense: 'PKI' },
  ], Date.now())
  const html = await get('/words/genres')
  assert.match(html, /3ジャンル　11語/)
  assert.match(html, /コンピュータシステムの全9語を見る/)
  assert.match(html, /href="\/words\?category=systems"/)
  assert.match(html, /認証・暗号.*RA.*PKI/s)
  assert.match(html, /未分類.*Undecided.*要確認/s)
  assert.doesNotMatch(html, /Private|Term8/)
  const all = await get('/words?category=systems')
  assert.match(all, /Term8/)
  assert.doesNotMatch(all, /Undecided|Private/)
})
