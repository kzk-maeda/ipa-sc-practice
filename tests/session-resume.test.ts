import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { defaultExam, getExam } from '../src/corpus/catalog'
import type { Database, Statement } from '../src/database'
import { app } from '../src/index'
import { dashboardData } from '../src/study/dashboard'
import { createSession, latestSessions, saveAttempt } from '../src/study/store'

function fixture(t: test.TestContext) {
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
  const get = (path: string) => app.request(path, {}, { APP_ENV: 'local', DB: db })
  const html = async (path: string) => {
    const response = await get(path)
    assert.equal(response.status, 200)
    return response.text()
  }
  const user = 'local-learner'
  const start = async (exam = defaultExam, learner = user) => {
    const id = crypto.randomUUID()
    assert.ok(await createSession(db, learner, id, exam))
    const answer = async (number: number) => {
      const item = exam.items[number - 1]
      assert.ok(await saveAttempt(db, learner, id, exam, item, {
        clientAttemptId: crypto.randomUUID(), choice: item.correct, confidence: null,
      }))
    }
    return { url: '/sessions/' + id, answer }
  }
  return { db, get, html, start, user }
}

test('home, morning practice and catalog agree on the most recently active unfinished repeat', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-01T01:00:00Z') })
  const { db, get, html, start, user } = fixture(t)
  const a = await start()
  const b = await start()
  const resume = async (url: string) => {
    assert.ok((await html('/')).includes(`href="${url}">演習を再開`))
    assert.equal((await get('/study')).headers.get('location'), url)
    assert.ok((await html('/catalog?year=2025')).includes(`href="${url}">続きから`))
  }
  await resume(b.url) // Tied start times are resolved by insertion order.
  t.mock.timers.tick(1)
  await a.answer(1)
  await start(defaultExam, 'other-learner')
  await resume(a.url)
  assert.equal((await get(a.url)).headers.get('location'), a.url + '/items/2')
  for (let i = 2; i <= defaultExam.questionCount; i++) await a.answer(i)
  await resume(b.url)
  assert.equal((await get(b.url)).headers.get('location'), b.url + '/items/1')
  const other = getExam('a2:2025:autumn')!
  const c = await start(other)
  for (const item of other.items) await c.answer(item.number)
  await resume(b.url)
  assert.equal((await get(c.url)).headers.get('location'), c.url + '/summary')
  assert.ok((await html('/catalog?subject=a2&year=2025')).includes(`href="${c.url}">演習結果を見る`))
  await b.answer(1)
  assert.equal((await latestSessions(db, user)).length, 2)
  assert.deepEqual((await dashboardData(db, user)).totals['A-1'], { answered: 31, correct: 31 })
})

test('next skips answered questions, wraps to gaps and goes straight to results after filling the last gap', async t => {
  const { start, get, html } = fixture(t)
  const { answer, url } = await start()
  const result = (number: number) => html(`${url}/items/${number}`)
  await answer(3)
  await answer(4)
  await answer(2)
  assert.ok((await result(2)).includes(`href="${url}/items/5">次の問題`))
  for (let i = 5; i <= defaultExam.questionCount; i++) await answer(i)
  assert.ok((await result(30)).includes(`href="${url}/items/1">未回答の問題へ`))
  await answer(1)
  assert.ok((await result(1)).includes(`href="${url}/summary">演習結果を見る`))
  assert.equal((await get('/study')).headers.get('location'), url)
  assert.equal((await get(url)).headers.get('location'), url + '/summary')
  assert.doesNotMatch(await html('/'), /演習を再開/)
})
