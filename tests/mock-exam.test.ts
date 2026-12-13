import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { app } from '../src/index'
import type { Database, Statement } from '../src/database'
import { defaultExam, getExam } from '../src/corpus/catalog'
import { readExam, examHistory } from '../src/study/mock-exam'

function fixture(t: test.TestContext) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-10T12:00:00Z') })
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  for (const file of readdirSync('migrations').filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync('migrations/' + file, 'utf8'))
  }
  function prepare(sql: string, args: (string | number | null)[] = []): Statement {
    const statement = sqlite.prepare(sql)
    return {
      bind: (...params) => prepare(sql, params),
      first: async <T>() => (statement.get(...args) as T | undefined) ?? null,
      all: async <T>() => ({ results: statement.all(...args) as T[] }),
      run: async () => ({ meta: { changes: Number(statement.run(...args).changes) } }),
    }
  }
  const db: Database = { prepare, batch: async () => { throw new Error('Unexpected batch') } }
  const env = { APP_ENV: 'local', DB: db }
  const origin = 'http://localhost'
  const id = crypto.randomUUID()
  const url = '/mock-exams/' + id
  const post = (data: Record<string, string>, path = url) => app.request(origin + path, {
    method: 'POST', headers: { Origin: origin }, body: new URLSearchParams(data),
  }, env)
  const page = async (path = url) => {
    const response = await app.request(origin + path, {}, env)
    assert.equal(response.status, 200)
    return response.text()
  }
  const start = async (exam = defaultExam) => {
    const response = await post({ form: exam.id, id }, '/mock-exams')
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('location'), url)
  }
  return { sqlite, db, page, post, start, id, url }
}

test('mock exam saves changes privately, tracks time and flags, and grades the whole sheet only on submission', async t => {
  const { sqlite, db, page, post, start, id, url } = fixture(t)
  await start()
  assert.equal(await readExam(db, 'another', id), null)
  assert.deepEqual(await examHistory(db, 'another', defaultExam), [])
  assert.match(await page(), /50:00/)
  assert.doesNotMatch(await page(url + '?review=1'), /正答 |公式解答|不正解|正解 |正解数/)
  t.mock.timers.tick(4_000)
  const saved = await post({ revision: '0', target: 'save', choice: 'イ' })
  assert.deepEqual(await saved.json(), { revision: 1 })
  await start()
  assert.equal((await post({ revision: '0', target: '0', choice: 'ウ' })).status, 409)
  t.mock.timers.tick(6_000)
  assert.equal((await post({ revision: '1', target: '2', choice: 'ア', flagged: '1' })).status, 303)
  t.mock.timers.tick(3_000)
  assert.equal((await post({ revision: '2', target: '0', choice: '' })).status, 303)
  const confirmation = await page()
  assert.match(confirmation, /未回答 29問 ・ 見直し 1問/)
  assert.match(confirmation, /問1　ア　0:10/)
  assert.match(confirmation, /問2　未回答　0:03/)
  assert.doesNotMatch(confirmation, /正答 |不正解|正解 /)
  t.mock.timers.tick(4_000)
  assert.equal((await post({ revision: '3', target: '1' })).status, 303)
  assert.match(await page(), /あとで見直す/)
  t.mock.timers.tick(2_000)
  await post({ revision: '4', target: '0', choice: 'ア' })
  await post({ revision: '5', target: 'submit' })
  const result = await page()
  assert.match(result, /正解 1 \/ 30問/)
  assert.match(result, /見直し 0問/)
  assert.match(result, /問1　ア　0:12/)
  assert.match(result, /経過時間 0:19/)
  assert.match(await page(url + '?review=1'), /正答 ア ・ あなたの回答 ア/)
  await post({ revision: '6', target: '2', choice: 'エ' })
  assert.equal(await page(), result)
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM study_sessions').get()?.count, 0)
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM attempts').get()?.count, 0)
})

test('an old booklet uses the A-2 server deadline even on refresh and rejects late edits', async t => {
  const { start, page, post, url } = fixture(t)
  const exam = getExam('a2:2020:october')!
  await start(exam)
  assert.match(await page(), /40:00/)
  assert.match(await page(), /data-booklet=/)
  t.mock.timers.tick(39 * 60_000 + 59_000)
  await post({ revision: '0', target: 'save', choice: exam.items[0].correct })
  assert.match(await page(), /残り .*0:01/)
  t.mock.timers.tick(1_000)
  await post({ revision: '1', target: '2', choice: '' })
  const expired = await page()
  assert.match(expired, /時間切れ/)
  assert.match(expired, /正解 1 \/ 25問/)
  assert.match(expired, /経過時間 40:00/)
  assert.match(await page(url + '?review=1'), /公式解答 PDF/)
  assert.match(await page('/mock-exams?form=' + exam.id), /結果を見る/)
})
