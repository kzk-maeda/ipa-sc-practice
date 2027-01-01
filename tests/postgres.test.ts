import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import pg from 'pg'
import { checkGeneration } from './word-generation'
import { checkIntervalMigration, checkWords } from './word-storage'
import { PgDatabase } from '../src/aws/postgres'
import { defaultExam } from '../src/corpus/catalog'
import { reviewAnswer, reviewItems } from '../src/study/review'
import { createSession, latestSessions, saveAttempt, sessionAttempts, progressData, setMark } from '../src/study/store'
import { clearThread, finishRequest, monthlyCosts, previousRequest, recentTurns, reserveRequest } from '../src/ai/store'
import { assessWork, afternoonWork, saveDraft } from '../src/study/afternoon'
import { dashboardData } from '../src/study/dashboard'
import { completeReview } from '../src/ai/recommend'
import { aiConfig } from '../src/ai/config'

if (process.env.CI && !process.env.PG_TEST_URL) throw new Error('CI requires PG_TEST_URL for the PostgreSQL integration test')

test('PostgreSQL grades and resumes sessions and serializes competing AI budget reservations', {
  skip: !process.env.PG_TEST_URL,
}, async t => {
  const schema = 'test_' + crypto.randomUUID().replaceAll('-', '')
  const pool = new pg.Pool({ connectionString: process.env.PG_TEST_URL, options: '-c search_path=' + schema })
  const db = new PgDatabase(pool)
  await pool.query('CREATE SCHEMA ' + schema)
  t.after(async () => {
    try { await pool.query('DROP SCHEMA ' + schema + ' CASCADE') } finally { await pool.end() }
  })
  for (const name of readdirSync('migrations/postgres').filter(name => name.endsWith('.sql')).sort()) {
    await pool.query(readFileSync('migrations/postgres/' + name, 'utf8'))
  }
  await checkIntervalMigration(db, async () => {
    await pool.query(readFileSync('migrations/postgres/009_word_interval.sql', 'utf8'))
  })
  await checkWords(db)
  await checkGeneration(db)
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
  const [marked] = await reviewItems(db, user, defaultExam.subject)
  assert.equal(marked.item_id, item.id)
  assert.ok(await reviewAnswer(db, user, marked, item.correct, item.correct, '2026-12-31'))
  assert.equal((await reviewItems(db, user, defaultExam.subject))[0].next_day, '2027-01-01')
  assert.equal(await reviewAnswer(db, user, marked, item.correct, item.correct, '2026-12-31'), false)
  const paper = '2025-autumn'
  assert.ok(await saveDraft(db, user, paper, 1, 0, ['答案', '', '', '']))
  assert.ok(await saveDraft(db, user, paper, 1, 0, ['答案', '', '', '']))
  assert.equal(await saveDraft(db, user, paper, 1, 0, ['競合', '', '', '']), false)
  assert.equal(await afternoonWork(db, 'other', paper, 1), null)
  assert.equal(await assessWork(db, 'other', paper, 1, 1, 'understood'), false)
  const draft = await dashboardData(db, user)
  assert.equal(draft.drafts, 1)
  assert.equal(draft.resume?.url, '/afternoon/2025-autumn/1')
  assert.equal(draft.totals['A-1'].answered, 1)
  assert.equal(draft.totals['A-1'].correct, 1)
  assert.equal((await dashboardData(db, 'other')).resume, undefined)
  assert.ok(await assessWork(db, user, paper, 1, 1, 'understood'))
  assert.equal((await dashboardData(db, user)).understood, 1)
  assert.ok(await saveDraft(db, user, paper, 1, 2, ['訂正', '', '', '']))
  assert.equal((await afternoonWork(db, user, paper, 1))?.assessment, null)
  const sheet = { legacy: ['訂正', '', '', ''], fields: { 's1-a': 'できる', 's2-4-e': '項目' } }
  assert.deepEqual(await saveDraft(db, user, paper, 1, 3, sheet), { revision: 4, assessment: null })
  assert.ok(await assessWork(db, user, paper, 1, 4, 'revisit'))
  assert.deepEqual(await saveDraft(db, user, paper, 1, 4, sheet), { revision: 5, assessment: 'revisit' })
  assert.equal(await saveDraft(db, user, paper, 1, 3, ['古い答案', '', '', '']), false)
  assert.deepEqual(JSON.parse((await afternoonWork(db, user, paper, 1))!.answers), sheet)
  const now = Date.now()
  const config = aiConfig({ AI_MODE: 'openai', OPENAI_API_KEY: 'fixture', AI_MONTHLY_BUDGET_USD: '0.01' })!
  const reserve = (userId: string) => ({ userId, id: crypto.randomUUID(), sessionId: id,
    position: 1, now, reserve: 6000, hash: 'test', question: '質問', promptVersion: 1 })
  const requests = [reserve(user), reserve('other')]
  const results = await Promise.all(requests.map(r => reserveRequest(db, r, config)))
  assert.equal(results.filter(Boolean).length, 1)
  const winner = requests[results.indexOf(true)]
  assert.equal(await clearThread(db, winner, now), false)
  const web = { calls: 1, sources: [{ title: 'IPA', url: 'https://www.ipa.go.jp/' }] }
  assert.ok(await finishRequest(db, winner.userId, winner.id, now, { question: '質問', answer: '解説', web }, null, 3000))
  assert.deepEqual((await previousRequest(db, winner.userId, winner.id, now))?.web, web)
  assert.equal((await previousRequest(db, winner.userId, winner.id, now))?.answer, '解説')
  const saved = await recentTurns(db, winner, now)
  assert.equal(saved.length, 1)
  assert.equal(saved[0].state, 'complete')
  assert.deepEqual(saved[0].web, web)
  assert.ok(await clearThread(db, winner, now))
  assert.equal((await previousRequest(db, winner.userId, winner.id, now))?.web, undefined)
  assert.deepEqual(await recentTurns(db, winner, now), [])
  assert.equal((await monthlyCosts(db, winner.userId, now)).total, 3000)
  const ergo = aiConfig({ AI_MODE: 'ergo', ERGO_INFERENCE: async () => { throw new Error() } })!
  const review = { ...reserve(user), purpose: 'review' as const, position: 6 }
  const lru = defaultExam.items[5]
  await saveAttempt(db, user, id, defaultExam, lru, { ...submission, choice: lru.correct, clientAttemptId: crypto.randomUUID() })
  assert.ok(await reserveRequest(db, review, ergo))
  const result = await completeReview(db, review, review.id, review.question, defaultExam, lru, lru.correct, ergo,
    async (_input, tools, _signal, record) => {
      tools.getProgress()
      const lesson = tools.findLessons().find(l => l.current)!
      const [practice] = tools.listReviewItems()
      await record({ input: 1000, output: 100 })
      await record({ input: 2000, output: 100 })
      return { advice: '最後の参照を確認しましょう。', lesson: lesson.id, practice: practice?.id ?? '' }
    })
  assert.ok('reply' in result)
  assert.equal(result.reply.plan?.fallback, false)
  assert.equal(result.reply.plan?.micros, 3960)
  // Compare the JSON seen by clients. Optional cards are omitted on the wire.
  assert.deepEqual((await previousRequest(db, user, review.id, now))?.plan, JSON.parse(JSON.stringify(result.reply.plan)))
  const unlimited = aiConfig({ AI_MODE: 'openai', OPENAI_API_KEY: 'fixture' })!
  const next = reserve(user)
  assert.deepEqual(await Promise.all([next, next].map(r => reserveRequest(db, r, unlimited))).then(rows => rows.sort()), [false, true])
  assert.equal(await reserveRequest(db, { ...reserve(user), position: 2, reserve: 6_000_000 }, unlimited), true)
})
