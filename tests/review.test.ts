import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import test, { type TestContext } from 'node:test'
import { defaultExam, exams, type ExamForm } from '../src/corpus/catalog'
import type { Database, Statement } from '../src/database'
import { app } from '../src/index'
import { markedAttempts } from '../src/study/review'
import { saveAttempt, setMark } from '../src/study/store'

const learner = 'local-learner'

function setup(t: TestContext) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  for (const file of readdirSync('migrations').filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync('migrations/' + file, 'utf8'))
  }
  const prepare = (sql: string, params: SQLInputValue[] = []): Statement => ({
    bind: (...values) => prepare(sql, values),
    first: async <T>() => (sqlite.prepare(sql).get(...params) as T) ?? null,
    all: async <T>() => ({ results: sqlite.prepare(sql).all(...params) as T[] }),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...params).changes) } }),
  })
  const db: Database = {
    prepare,
    batch: <T>(queries: Statement[]) => Promise.all(queries.map(q => q.all<T>())),
  }
  const session = (form: ExamForm, user = learner) => {
    const id = crypto.randomUUID()
    sqlite.prepare('INSERT INTO study_sessions (id, user_id, form_id, corpus_version, started_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, user, form.id, form.version, new Date().toISOString())
    return id
  }
  const origin = 'http://localhost'
  const request = (path: string, body?: URLSearchParams) => app.request(origin + path, body
    ? { method: 'POST', headers: { Origin: origin }, body } : {},
  { DB: db, APP_ENV: 'local', ASSETS: { fetch: async () => new Response() } })
  return { sqlite, db, session, request }
}

test('the full review list includes older booklet answers, deduplicates and unmarks only the current learner', async t => {
  const { sqlite, db, session, request } = setup(t)
  const booklet = exams.find(form => form.subject === 'A-1' && form.format === 'booklet')!
  const first = booklet.items[0]
  const submission = () => ({ choice: 'ア' as const, confidence: null, clientAttemptId: crypto.randomUUID() })
  const old = session(booklet)
  const latest = session(booklet)
  await saveAttempt(db, learner, old, booklet, first, submission())
  await setMark(db, learner, first.group, true)
  await saveAttempt(db, learner, latest, booklet, first, submission())
  sqlite.exec("UPDATE attempts SET answered_at = '2020-01-01T00:00:00Z'")
  const other = session(booklet, 'other')
  await saveAttempt(db, 'other', other, booklet, first, submission())
  await setMark(db, 'other', first.group, true)
  const recent = session(defaultExam)
  for (const item of defaultExam.items) await saveAttempt(db, learner, recent, defaultExam, item, submission())
  await setMark(db, learner, defaultExam.items[0].group, true)
  const progress = await (await request('/progress?subject=a1')).text()
  assert.ok(progress.includes('href="/review?subject=a1"'))
  assert.ok(!progress.includes(latest))
  const page = await (await request('/review?subject=a1')).text()
  assert.ok(page.includes('/sessions/' + latest + '/items/1#result'))
  assert.ok(page.includes('/sessions/' + recent + '/items/1#result'))
  assert.ok(page.includes('公式冊子で演習'))
  assert.ok(!page.includes(other) && !page.includes(old))
  assert.equal((await markedAttempts(db, learner, 'A-2')).length, 0)
  const clear = await request('/review/' + first.id + '/unmark', new URLSearchParams())
  assert.equal(clear.status, 303)
  assert.equal(clear.headers.get('Location'), '/review?subject=a1')
  assert.deepEqual((await markedAttempts(db, learner, 'A-1')).map(a => a.session_id), [recent])
  assert.deepEqual((await markedAttempts(db, 'other', 'A-1')).map(a => a.session_id), [other])
})
