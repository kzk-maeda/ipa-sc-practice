import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import pg from 'pg'
import { PgDatabase } from '../src/aws/postgres'
import { defaultExam } from '../src/corpus/catalog'
import { createSession, latestSessions, saveAttempt, sessionAttempts, progressData, setMark } from '../src/study/store'
import { clearThread, finishRequest, previousRequest, recentTurns, reserveRequest } from '../src/ai/store'
import { aiConfig } from '../src/ai/config'

test('PostgreSQL grades and resumes sessions and serializes competing AI budget reservations', {
  skip: !process.env.PG_TEST_URL && 'Set PG_TEST_URL for the PostgreSQL integration test',
}, async t => {
  const schema = 'test_' + crypto.randomUUID().replaceAll('-', '')
  const pool = new pg.Pool({ connectionString: process.env.PG_TEST_URL, options: '-c search_path=' + schema })
  const db = new PgDatabase(pool)
  await pool.query('CREATE SCHEMA ' + schema)
  t.after(async () => {
    try { await pool.query('DROP SCHEMA ' + schema + ' CASCADE') } finally { await pool.end() }
  })
  await pool.query(readFileSync('migrations/postgres/001_study.sql', 'utf8'))
  const user = 'test-user'
  const id = crypto.randomUUID()
  const item = defaultExam.items[0]
  const submission = { clientAttemptId: crypto.randomUUID(), choice: item.correct, confidence: null }
  assert.ok(await createSession(db, user, id, defaultExam, submission))
  assert.ok(await saveAttempt(db, user, id, defaultExam, item, submission))
  assert.equal((await latestSessions(db, user))[0].id, id)
  assert.equal((await sessionAttempts(db, user, id)).length, 1)
  await setMark(db, user, item.group, true)
  const progress = await progressData(db, user, defaultExam.subject)
  assert.equal(progress.stats.correct, 1)
  assert.ok(progress.marks.has(item.group))
  const now = Date.now()
  const config = aiConfig({ AI_MODE: 'openai', OPENAI_API_KEY: 'fixture', AI_MONTHLY_BUDGET_USD: '0.01' })!
  const reserve = (userId: string) => ({ userId, id: crypto.randomUUID(), sessionId: id,
    position: 1, now, reserve: 6000, hash: 'test', promptVersion: 1 })
  const requests = [reserve(user), reserve('other')]
  const results = await Promise.all(requests.map(r => reserveRequest(db, r, config)))
  assert.equal(results.filter(Boolean).length, 1)
  const winner = requests[results.indexOf(true)]
  assert.equal(await clearThread(db, winner, now), false)
  assert.ok(await finishRequest(db, winner.userId, winner.id, now, { question: '質問', answer: '解説' }, null, 3000))
  assert.equal((await previousRequest(db, winner.userId, winner.id, now))?.answer, '解説')
  assert.equal((await recentTurns(db, winner, now)).length, 1)
  assert.ok(await clearThread(db, winner, now))
  assert.deepEqual(await recentTurns(db, winner, now), [])
})
