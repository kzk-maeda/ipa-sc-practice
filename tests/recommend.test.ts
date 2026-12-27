import assert from 'node:assert/strict'
import test from 'node:test'
import { renderAnswer } from '../src/ai/markdown'
import type { ReviewInference, ReviewPlan } from '../src/ai/recommend'
import type { ErgoInference } from '../src/ai/config'
import { app } from '../src/index'
import { database } from './ai-database'

const origin = 'http://localhost'
function fixture(db: D1Database, infer?: ReviewInference, budget?: string) {
  const clientSessionId = crypto.randomUUID()
  const searches: string[] = []
  const search: ErgoInference = async (_instructions, input) => {
    searches.push(input)
    return { answer: '検索の結果', incomplete: false, usage: { input: 100, output: 20 } }
  }
  const env = {
    APP_ENV: 'local', AI_MODE: 'ergo', DB: db, ASSETS: { fetch: async () => new Response() },
    ERGO_INFERENCE: search, ERGO_WEB_INFERENCE: search, REVIEW_INFERENCE: infer, AI_MONTHLY_BUDGET_USD: budget,
  }
  const post = (path: string, data: object, accept = 'application/json') => app.request(origin + path, {
    method: 'POST', headers: { Origin: origin, Accept: accept, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }, env)
  const get = (path: string) => app.request(origin + path, {}, env)
  const start = (formId = 'a2:2025:autumn') => post('/sessions', { formId, clientSessionId })
  const item = (n: number) => '/sessions/' + clientSessionId + '/items/' + n
  const answer = (n: number) => post(item(n) + '/answer',
    { choice: 'ア', confidence: 'unsure', clientAttemptId: crypto.randomUUID() })
  return { post, get, start, item, answer, searches }
}

test('post-answer review replays one saved plan and never leaks into ordinary web chat', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const inputs: string[] = []
  const { post, get, start, item, answer, searches } = fixture(db, async (input, tools, _signal, record) => {
    inputs.push(input)
    tools.getProgress()
    tools.listReviewItems()
    tools.findLessons()
    await record({ input: 1000, output: 10 })
    await record({ input: 2000, output: 10 })
    return { practice: 'Q1', lesson: 'L1', advice: '本人確認の流れを整理しましょう。' }
  })
  await start()
  const path = item(4) + '/ai'
  const data = { clientRequestId: crypto.randomUUID(), prompt: 'review', question: '今日は10分' }
  assert.equal((await post(path, data)).status, 403)
  await answer(11)
  await answer(4)
  assert.match(await (await get(item(4))).text(), /履歴から次の復習を選ぶ/)
  const stream = await (await post(path, data, 'text/event-stream')).text()
  assert.doesNotMatch(stream, /event: delta|toolUse|listReviewItems/)
  const done = JSON.parse(stream.split('event: done')[1].split('data: ')[1].trim())
  assert.equal(done.costs.monthly.total, 3366)
  assert.equal(done.plan.calls, 2)
  assert.equal(done.plan.fallback, false)
  assert.equal(done.plan.progress.sampleSize, 2)
  assert.equal(done.web, undefined)
  for (const response of [await post(path, data), await get(path + '/' + data.clientRequestId)]) {
    assert.deepEqual((await response.json<{ plan: ReviewPlan }>()).plan, done.plan)
  }
  const html = await (await get(item(4))).text()
  for (const card of [done.plan.lesson, done.plan.practice]) {
    assert.ok(html.includes(card.href))
    assert.equal((await get(card.href)).status, 200)
  }
  assert.equal((await post(path, { ...data, prompt: undefined })).status, 409)
  assert.equal(inputs.length, 1)
  assert.match(inputs[0], /今日は10分/)
  assert.doesNotMatch(inputs[0], /local-learner|session/)
  assert.equal(searches.length, 0)
  await post(path, { clientRequestId: crypto.randomUUID(), question: '解説して' })
  assert.equal(searches.length, 1)
  assert.doesNotMatch(searches[0], /今日は10分|本人確認の流れ|sampleSize/)
  assert.equal((await post(path + '/clear', {})).status, 200)
  const row = sqlite.prepare("SELECT * FROM ai_requests WHERE purpose='review'").get()!
  assert.equal(row.review_plan, null)
  assert.equal(row.question, null)
  assert.equal(row.charged_micros, 3366)
})

test('no booklet transcription or inference is needed without candidates and caps disable review', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  let calls = 0
  const infer = async () => { calls++; throw new Error() }
  for (const [binding, budget, expected] of [[undefined, undefined, 404], [infer, '1', 404], [infer, undefined, 200]] as const) {
    const { post, start, item, answer } = fixture(db, binding, budget)
    await start('a2:2020:october')
    await answer(1)
    const response = await post(item(1) + '/ai', { prompt: 'review', clientRequestId: crypto.randomUUID() })
    assert.equal(response.status, expected)
    if (expected === 200) {
      const { plan } = await response.json<{ plan: ReviewPlan }>()
      assert.equal(plan.calls, 0)
      assert.equal(plan.progress, undefined)
      assert.equal(plan.overview, '/review?subject=a2&filter=due')
    }
  }
  assert.equal(calls, 0)
})

test('interrupted and invalid selections fall back to trusted cards without hiding incomplete costs', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const { post, get, start, item, answer } = fixture(db, async (input, tools, _signal, record) => {
    tools.getProgress()
    tools.findLessons()
    await record({ input: 1000, output: 100 })
    if (input.includes('失敗')) {
      await record(null)
      throw new Error()
    }
    return { lesson: 'L90', practice: '', advice: '無効な提案です。' }
  })
  await start()
  await answer(4)
  for (const question of ['失敗', '不正']) {
    const result = await post(item(4) + '/ai', { prompt: 'review', question, clientRequestId: crypto.randomUUID() })
    const { plan, answer: text } = await result.json<{ plan: ReviewPlan; answer: string }>()
    assert.doesNotMatch(text, /無効な提案/)
    assert.equal(plan.fallback, true)
    assert.equal(plan.micros, 1430)
    assert.equal(plan.lesson?.href, '/contents/crypto-auth/pki')
    assert.equal(plan.missing, question === '失敗')
    assert.doesNotMatch(renderAnswer(text, undefined, plan), /概算|\$/)
    if (plan.missing) assert.match(await (await get('/progress?subject=a2')).text(), /使用量が判明した分のみ/)
    const hostile = { ...plan, overview: '//example.org', lesson: { label: '偽', href: 'https://example.org' } }
    assert.doesNotMatch(renderAnswer('<script>', undefined, hostile), /<script>|example.org/)
  }
})
