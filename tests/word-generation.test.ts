import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { aiConfig } from '../src/ai/config'
import { monthlyCosts } from '../src/ai/store'
import { generateDefinitions } from '../src/ai/words'
import { exams, getExam } from '../src/corpus/catalog'
import { app } from '../src/index'
import { createSession, saveAttempt } from '../src/study/store'
import { candidates } from '../src/vocabulary/candidates'
import { identify, extract } from '../src/vocabulary/catalog'
import { editWord } from '../src/vocabulary/library'
import { concept, registerWords, registrationWords, wordById } from '../src/vocabulary/store'
import { database } from './ai-database'
import { lru } from './word-storage'
import { answer, checkGeneration } from './word-generation'

test('D1 purpose migration preserves chat, review, billing and indexes', t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const migrate = (name: string) => db.exec(readFileSync('migrations/' + name + '.sql', 'utf8'))
  for (const name of ['0003_ai_requests', '0007_ai_web_evidence', '0008_ai_purpose']) migrate(name)
  db.exec(`INSERT INTO ai_requests VALUES ('user','req','session',1,'hash','model',1,'complete',1,2,
    'today','month',10,9,8,7,3,'Q','A','sources','review','steps','plan')`)
  const state = () => [db.prepare('SELECT rowid,* FROM ai_requests').all(),
    db.prepare("SELECT name FROM sqlite_master WHERE type='index' ORDER BY name").all()]
  const before = state()
  migrate('0010_word_ai')
  assert.deepEqual(state(), before)
  assert.throws(() => db.exec("UPDATE ai_requests SET purpose='invalid'"))
  db.exec("UPDATE ai_requests SET purpose='word'")
})

test('all text questions have a reviewed topic, aliases merge and ambiguous senses stay distinct', () => {
  const text = exams.flatMap(e => e.items).filter(q => q.format === 'text')
  assert.ok(text.length >= 85)
  for (const item of text) assert.equal(candidates(item)[0].importance, 3, item.id)
  const ra = candidates(getExam('a2:2025:autumn')!.items[3])
  assert.deepEqual(ra.map(w => [w.term, w.importance]), [['RA', 3], ['PKI', 2], ['CA', 1]])
  assert.equal(concept(ra[0]), concept(identify('登録局')))
  assert.equal(concept(ra[0]), concept(identify('Registration Authority')))
  assert.notEqual(concept(ra[0]), concept(identify('ＲＡ', 'IPv6')))
  assert.equal(extract('IPv6 の RA（ルータ広告）').find(w => w.term === 'RA')!.sense, 'IPv6')
  assert.equal(extract('ＲＡ').length, 2)
  assert.deepEqual(extract('DDoS\nアサーバのIPアドレス').map(w => w.term), ['DDoS', 'IPアドレス'])
  assert.equal(extract('ＣＳＲＦ とクロスサイトリクエストフォージェリ').length, 1)
  const ids = ['a1:2025:spring', 'a1:2025:autumn'].map(id => concept(candidates(getExam(id)!.items[5])[0]))
  assert.equal(ids[0], ids[1])
})

test('fallback and word-specific accounting are isolated from chat', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  await checkGeneration(db)
})

test('an answered question accepts only its own candidates, settles partial responses once and retries a draft', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const user = 'local-learner'
  const origin = 'http://localhost'
  const exam = getExam('a2:2025:autumn')!
  const item = exam.items[3]
  const sessionId = crypto.randomUUID()
  const inputs: string[] = []
  const env = { APP_ENV: 'local', DB: db, AI_MODE: 'ergo', ASSETS: { fetch: async () => new Response() },
    ERGO_INFERENCE: async (_system: string, input: string) => {
      inputs.push(input)
      const cards = [answer, { ...answer, id: 2, tip: 'https://bad.example' }]
      return { answer: JSON.stringify({ cards }), usage: { input: 1200, output: 300 }, incomplete: false }
    },
    ERGO_WEB_INFERENCE: async () => { throw Error('unexpected web search') },
  }
  const path = '/words/registrations'
  const post = (target: string, data: URLSearchParams) => app.request(origin + target, {
    method: 'POST', headers: { Origin: origin }, body: data,
  }, env)
  const requestId = crypto.randomUUID()
  const data = new URLSearchParams({ sessionId, version: exam.version, position: '4', requestId, estimate: '100000' })
  data.append('candidate', concept(identify('登録局')))
  data.append('candidate', concept(identify('PKI')))
  assert.equal((await post(path, data)).status, 404)
  await createSession(db, user, sessionId, exam)
  assert.equal((await post(path, data)).status, 403)
  await saveAttempt(db, user, sessionId, exam, item, { choice: 'ア', confidence: null, clientAttemptId: crypto.randomUUID() })
  const tampered = new URLSearchParams(data)
  tampered.append('candidate', concept(identify('LRU')))
  assert.equal((await post(path, tampered)).status, 400)
  const preview = await post(path + '/preview', data)
  assert.match(await preview.text(), /新規 2語/)
  assert.equal(inputs.length, 0)
  assert.equal((await post(path, data)).status, 303)
  assert.equal((await post(path, data)).status, 303)
  data.set('requestId', crypto.randomUUID())
  assert.equal((await post(path, data)).status, 303)
  assert.equal(inputs.length, 1)
  assert.ok(!inputs[0].includes(user) && !inputs[0].includes(sessionId))
  if (item.format === 'text') for (const choice of item.options) assert.ok(!inputs[0].includes(choice))
  const status = await app.request(origin + path + '/' + requestId, {}, env)
  assert.deepEqual(await status.json(), { created: 2, ready: 1, pending: 0, drafts: 1 })
  const cards = await registrationWords(db, user, requestId)
  const draft = cards.find(w => !w.definition)!
  assert.equal(draft.term, 'PKI')
  assert.equal(draft.generation_id, null)
  assert.equal((await monthlyCosts(db, user, Date.now())).total, 2310)
  const detail = '/words/' + draft.id
  const html = await (await app.request(origin + detail, {}, env)).text()
  const estimate = html.match(/name="estimate" value="(\d+)"/)![1]
  const retry = () => post(detail + '/generate', new URLSearchParams({ revision: String(draft.revision), estimate }))
  assert.equal((await retry()).status, 303)
  assert.equal((await retry()).status, 409)
  assert.equal(inputs.length, 2)
  assert.deepEqual(JSON.parse(inputs[1]).words.map((w: { term: string }) => w.term), ['PKI'])
  assert.equal((await wordById(db, user, draft.id))!.author, 'ai')
})

test('manual edits, deleted cards and expired leases cannot be overwritten by late completions', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const user = 'test'
  const id = crypto.randomUUID()
  const { created } = await registerWords(db, user, id, ['one','two','three'].map(term => ({
    ...lru, term, definition: '',
  })), Date.now(), 60000)
  const config = aiConfig({ AI_MODE: 'ergo', ERGO_INFERENCE: async () => {
    await editWord(db, user, created[0].id, 1, { ...lru, definition: 'manual' })
    sqlite.prepare('DELETE FROM word_cards WHERE id=?').run(created[1].id)
    sqlite.prepare('UPDATE word_cards SET generation_until = 1 WHERE id=?').run(created[2].id)
    return { answer: JSON.stringify({ cards: [1,2,3].map(id => ({ ...answer, id })) }),
      usage: { input: 500, output: 10 }, incomplete: false }
  } })!
  await generateDefinitions(db, user, id, created, config)
  assert.equal((await wordById(db, user, created[0].id))!.definition, 'manual')
  assert.equal(await wordById(db, user, created[1].id), null)
  assert.equal((await wordById(db, user, created[2].id))!.definition, '')
})

test('booklet OCR posts only selected terms and reconnects to one pending inference', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const user = 'local-learner'
  const exam = getExam('a2:2025:spring')!
  const sessionId = crypto.randomUUID()
  const requestId = crypto.randomUUID()
  const url = 'http://localhost/words/registrations'
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  const inputs: string[] = []
  const env = { APP_ENV: 'local', DB: db, AI_MODE: 'ergo', ASSETS: { fetch: async () => new Response() },
    ERGO_INFERENCE: async (_instructions: string, input: string) => {
      inputs.push(input)
      await hold
      return { answer: JSON.stringify({ cards: [answer] }), usage: { input: 500, output: 60 }, incomplete: false }
    } }
  await createSession(db, user, sessionId, exam, { choice: 'ア', confidence: null, clientAttemptId: crypto.randomUUID() })
  const body = { version: exam.version, sessionId, requestId, position: '1', ocr: JSON.stringify(['DNS', '']),
    estimate: '100000', bookletText: 'private-ocr', question: 'private-question' }
  const submit = (accept: string) => app.request(url, {
    method: 'POST', body: new URLSearchParams(body), headers: { Origin: 'http://localhost', Accept: accept },
  }, env, { waitUntil() {} } as unknown as ExecutionContext)
  const output = (await submit('application/x-ndjson')).body!.getReader()
  const pending = JSON.parse(new TextDecoder().decode((await output.read()).value))
  assert.equal(pending.pending, 1)
  const read = async () => (await app.request(url + '/' + requestId, {}, env)).json()
  assert.deepEqual(await read(), pending)
  assert.equal((await submit('text/html')).status, 303)
  release()
  assert.equal(JSON.parse(new TextDecoder().decode((await output.read()).value)).ready, 1)
  assert.equal(inputs.length, 1)
  assert.doesNotMatch(inputs[0], /private-|material|sessionId|answer|correct/)
  assert.deepEqual(JSON.parse(inputs[0]).words.map((w: { term: string }) => w.term), ['DNS'])
  assert.deepEqual(await read(), { created: 1, ready: 1, pending: 0, drafts: 0 })
  await registerWords(db, 'someone-else', sessionId, [lru], Date.now())
  assert.equal((await app.request(url + '/' + sessionId, {}, env)).status, 404)
})

test('selected text shares the word limit and alias check with OCR and manual entries', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const sessionId = crypto.randomUUID()
  const exam = getExam('a2:2025:spring')!
  await createSession(db, 'local-learner', sessionId, exam, {
    choice: 'ア', confidence: null, clientAttemptId: crypto.randomUUID(),
  })
  const env = { APP_ENV: 'local', DB: db, ASSETS: { fetch: async () => new Response() } }
  const preview = (...terms: string[]) => {
    const body = new URLSearchParams({
      sessionId, version: exam.version, position: '1', term: 'CA', ocr: JSON.stringify(['PKI', '']),
    })
    for (const term of terms) body.append('excerpt', term)
    return app.request('http://localhost/words/registrations/preview', {
      method: 'POST', headers: { Origin: 'http://localhost' }, body,
    }, env)
  }
  assert.match(await (await preview('認証局', 'ＰＫＩ', 'TLS', 'tls')).text(), /新規 3語/)
  const six = ['DNS', 'IP', 'SMTP', 'HTTP', 'TCP', 'UDP']
  assert.match(await (await preview(...six)).text(), /新規 8語/)
  assert.equal((await preview(...six, 'SSH')).status, 400)
  for (const invalid of ['a'.repeat(81), 'a\nb', '   ']) {
    assert.equal((await preview('DNS', invalid)).status, 400)
  }
})
