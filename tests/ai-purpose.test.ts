import assert from 'node:assert/strict'
import test from 'node:test'
import { database } from './ai-database'
import { aiConfig } from '../src/ai/config'
import { reviewMeter } from '../src/ai/meter'
import { settleQuestion } from '../src/ai/ask'
import { explanationHistory, hashQuestion, monthlyCosts, recentTurns, reserveRequest } from '../src/ai/store'

const thread = { userId: 'learner', sessionId: 'session', position: 1 }
const question = 'この問題について教えて'
const config = aiConfig({ AI_MODE: 'ergo', ERGO_INFERENCE: async () => { throw Error() } })!

test('a review shares the timeline and deletion scope but cannot enter the explanation prompt', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const legacy = await hashQuestion(thread, question)
  const hash = await hashQuestion(thread, question, '', 'review')
  assert.notEqual(legacy, hash)
  const now = Date.now()
  const base = { ...thread, hash, question, now, reserve: 10000, promptVersion: 1 }
  for (const purpose of ['explanation', 'review'] as const) {
    assert.ok(await reserveRequest(db, { ...base, id: purpose, purpose }, config))
    const reply = { question, model: config.model, answer: purpose }
    await settleQuestion(db, thread.userId, purpose, reply, null, 0, config.model)
  }
  assert.equal((await recentTurns(db, thread, now)).length, 2)
  assert.deepEqual((await explanationHistory(db, thread, now)).map(row => row.answer), ['explanation'])
})

test('a failed review retains its measured steps without adding the reservation or charging twice', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const now = Date.now()
  const request = { ...thread, id: 'one', purpose: 'review' as const, question, now, hash: 'hash', reserve: 50000, promptVersion: 1 }
  assert.ok(await reserveRequest(db, request, config))
  const meter = reviewMeter(db, thread.userId, request.id, config)
  await meter.record({ input: 1000, output: 1000 })
  await meter.record(null)
  await meter.record({ input: 1000, output: 1000 })
  const step = meter.snapshot()
  assert.equal(step.missing, true)
  assert.equal(step.micros, 8800)
  assert.equal((await monthlyCosts(db, thread.userId, now)).total, 8800)
  await settleQuestion(db, thread.userId, request.id, null, step.usage, step.micros, config.model)
  await assert.rejects(meter.record({ input: 1, output: 1 }))
  assert.equal((await monthlyCosts(db, thread.userId, now)).total, 8800)
})
