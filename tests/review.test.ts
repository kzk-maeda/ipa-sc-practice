import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import test, { type TestContext } from 'node:test'
import { defaultExam, exams, type ExamForm } from '../src/corpus/catalog'
import type { Database, Statement } from '../src/database'
import { app } from '../src/index'
import { due, matches, reviewAnswer, reviewDay, reviewItems } from '../src/study/review'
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
  assert.equal((await reviewItems(db, learner, 'A-2')).length, 0)
  const clear = await request('/review/' + first.id + '/unmark', new URLSearchParams())
  assert.equal(clear.status, 303)
  assert.equal(clear.headers.get('Location'), '/review?subject=a1')
  const marked = async (user: string) => (await reviewItems(db, user, 'A-1')).filter(a => a.marked).map(a => a.session_id)
  assert.deepEqual(await marked(learner), [recent])
  assert.deepEqual(await marked('other'), [other])
})

test('practice hides answers, grades once, and keeps the regular session and marks intact', async t => {
  const { db, sqlite, session, request } = setup(t)
  const id = session(defaultExam)
  const [wrong, unsure, marked, mastered] = defaultExam.items
  for (const item of [wrong, unsure, marked, mastered]) {
    await saveAttempt(db, learner, id, defaultExam, item, {
      choice: item === wrong ? item.correct === 'ア' ? 'イ' : 'ア' : item.correct,
      confidence: item === unsure ? 'unsure' : null,
      clientAttemptId: crypto.randomUUID(),
    })
  }
  await setMark(db, learner, marked.group, true)
  const items = await reviewItems(db, learner, 'A-1')
  const today = reviewDay()
  assert.equal(items.length, 3)
  assert.deepEqual(items.filter(item => matches(item, 'wrong', today)).map(item => item.item_id), [wrong.id])
  assert.deepEqual(items.filter(item => matches(item, 'unsure', today)).map(item => item.item_id), [unsure.id])
  assert.deepEqual(items.filter(item => matches(item, 'marked', today)).map(item => item.item_id), [marked.id])
  assert.equal((await request('/review/' + mastered.id + '/practice')).status, 404)
  const url = '/review/' + wrong.id + '/practice?filter=due'
  const before = await (await request(url)).text()
  assert.equal(wrong.format, 'text')
  assert.ok(before.includes(wrong.prompt))
  assert.ok(!before.includes('公式正答') && !before.includes(wrong.explanation))
  const post = () => request(url, new URLSearchParams({ choice: wrong.correct, session: id, revision: '0' }))
  const reply = await post()
  assert.equal(reply.status, 303)
  const after = await (await request(reply.headers.get('Location')!)).text()
  assert.ok(after.includes('公式正答') && after.includes('次の復習へ') && after.includes(wrong.explanation))
  assert.equal((await post()).status, 409)
  assert.equal(sqlite.prepare('SELECT correct FROM attempts WHERE session_id = ? AND position = ?').get(id, wrong.number)?.correct, 0)
  assert.equal((await reviewItems(db, learner, 'A-1')).filter(item => due(item, today)).length, 2)
  assert.equal((await reviewItems(db, 'other', 'A-1')).length, 0)
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM study_sessions').get()?.n, 1)
})

test('the JST schedule advances only when due and resets on a miss or a newer regular attempt', async t => {
  const { db, session } = setup(t)
  const booklet = exams.find(f => f.subject === 'A-2' && f.format === 'booklet')!
  const item = booklet.items[0]
  const regular = () => saveAttempt(db, learner, session(booklet), booklet, item, {
    choice: item.correct, confidence: 'unsure', clientAttemptId: crypto.randomUUID(),
  })
  await regular()
  const load = async () => (await reviewItems(db, learner, 'A-2'))[0]
  const practice = async (date: string, next: string | null, miss = false) => {
    const before = await load()
    const answer = miss ? item.correct === 'イ' ? 'ア' : 'イ' : item.correct
    assert.ok(await reviewAnswer(db, learner, before, answer, item.correct, date))
    assert.equal((await load()).next_day, next)
  }
  assert.equal(reviewDay(Date.parse('2028-02-28T14:59:59Z')), '2028-02-28')
  assert.equal(reviewDay(Date.parse('2028-02-28T15:00:00Z')), '2028-02-29')
  await practice('2028-02-27', '2028-02-28')
  await practice('2028-02-28', '2028-02-29', true)
  assert.equal((await load()).streak, 0)
  await practice('2028-02-29', '2028-03-01')
  await practice('2028-03-01', '2028-03-04')
  await practice('2028-03-03', '2028-03-04')
  await practice('2028-03-04', '2028-03-11')
  await practice('2028-03-11', '2028-03-25')
  await practice('2028-03-25', null)
  assert.equal(due(await load(), '2028-03-26'), false)
  await regular()
  assert.equal(due(await load(), '2028-03-26'), true)
})
