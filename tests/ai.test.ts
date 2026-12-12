import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import test from 'node:test'
import { type AppEnv } from '../src/auth/access'
import { finishRequest, monthlyCosts, pruneAi, reserveRequest } from '../src/ai/store'
import { aiConfig } from '../src/ai/config'
import { questionMicros } from '../src/ai/pricing'
import { app } from '../src/index'

function database() {
  const sqlite = new DatabaseSync(':memory:')
  for (const migration of ['0001_study', '0002_session_initial_attempt', '0003_ai_requests']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${migration}.sql`, import.meta.url), 'utf8'))
  }
  const prepare = (sql: string, values: SQLInputValue[] = []) => ({
    bind: (...bound: SQLInputValue[]) => prepare(sql, bound),
    get: () => sqlite.prepare(sql).get(...values) ?? null,
    rows: () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } }),
  })
  const db = {
    prepare: (sql: string) => {
      const statement = prepare(sql)
      return {
        ...statement,
        bind: (...values: SQLInputValue[]) => {
          const bound = prepare(sql, values)
          return { ...bound, first: bound.get, all: bound.rows, sql }
        },
      }
    },
    batch: async (statements: Array<ReturnType<typeof prepare> & { sql: string }>) => {
      sqlite.exec('BEGIN')
      try {
        const results = statements.map(statement => statement.sql.trimStart().startsWith('SELECT') ? statement.rows() : statement.run())
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  } as unknown as D1Database
  return { sqlite, db }
}

const origin = 'http://localhost'
const sessionId = 'aa17250f-b890-4475-9b01-57c765c15df1'
const path = `/sessions/${sessionId}/items/1`
const settings = { APP_ENV: 'local', AI_MODE: 'openai', OPENAI_API_KEY: 'test-only' }

function seed(sqlite: DatabaseSync, id = sessionId, user = 'local-learner', booklet = false) {
  const form = booklet ? 'a2:2020:october' : 'a1:2025:spring'
  const version = booklet ? 'a2-2020-october-v1' : '2025-spring-v1'
  sqlite.prepare('INSERT INTO study_sessions (id, user_id, form_id, corpus_version, started_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, user, form, version, '2026-11-22T00:00:00Z')
}

function upstream(text = '<script>学習メモ</script>') {
  const records = [
    { type: 'response.output_text.delta', delta: text.slice(0, 9) },
    { type: 'response.output_text.delta', delta: text.slice(9) },
    { type: 'response.completed', response: { usage: { input_tokens: 37, output_tokens: 12 } } },
  ]
  const bytes = new TextEncoder().encode(records.map(record => `data: ${JSON.stringify(record)}\r\n\r\n`).join(''))
  return new Response(new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7))
      controller.close()
    },
  }))
}

test('Responses API is gated by the submitted answer, streams and replays, and stores scoped context', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  seed(sqlite)
  const foreign = crypto.randomUUID()
  const booklet = crypto.randomUUID()
  seed(sqlite, foreign, 'different-learner')
  seed(sqlite, booklet, 'local-learner', true)

  const requests: Record<string, unknown>[] = []
  let fail = false
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    const expected = new Headers(init.headers)
    assert.equal(expected.get('authorization'), 'Bearer test-only')
    assert.equal(init.redirect, 'manual')
    requests.push(JSON.parse(String(init.body)))
    return fail ? new Response('', { status: 503 }) : upstream()
  })

  const env: AppEnv['Bindings'] = { ...settings, DB: db, ASSETS: { fetch: async () => new Response() } }
  const post = (url: string, input: unknown = {}, accept = 'application/json') =>
    app.request(origin + url, {
      method: 'POST', headers: { Origin: origin, Accept: accept, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }, env)
  const id = crypto.randomUUID()
  const request = { clientRequestId: id, question: '途中の計算を教えてください。' }
  assert.equal((await post(path + '/ai', request)).status, 403)
  assert.equal((await post(`/sessions/${foreign}/items/1/ai`, request)).status, 404)
  assert.equal((await post(`/sessions/${booklet}/items/1/ai`, request)).status, 403)
  assert.equal(requests.length, 0)
  assert.equal((await post(path + '/answer', { choice: 'イ', clientAttemptId: crypto.randomUUID() })).status, 200)
  assert.equal((await post(path + '/ai', { ...request, question: 'あ'.repeat(1501) })).status, 400)

  const stream = await post(path + '/ai', request, 'text/event-stream')
  assert.equal(stream.headers.get('Cache-Control'), 'private, no-store')
  assert.match(stream.headers.get('Content-Type')!, /text\/event-stream/)
  const streamed = await stream.text()
  assert.match(streamed, /event: delta/)
  assert.match(streamed, /event: done/)
  const done = JSON.parse(streamed.split('event: done')[1].split('data: ')[1].trim())
  assert.equal(requests[0].store, false)
  assert.equal(requests[0].model, 'gpt-4.1-mini')
  assert.equal(requests[0].max_output_tokens, 800)
  assert.equal(requests[0].tools, undefined)
  assert.doesNotMatch(String(requests[0].input), /local-learner/)
  const details = JSON.parse(String(requests[0].input))
  assert.equal(details.教材.公式正答, 'ア')
  assert.equal(details.教材.利用者の回答, 'イ')
  assert.equal(details.質問, request.question)
  assert.deepEqual(details.直近の会話, [])
  const accounting = sqlite.prepare('SELECT state, input_tokens, output_tokens, charged_micros, reserved_micros FROM ai_requests WHERE id = ?').get(id)!
  assert.equal(accounting.state, 'complete')
  assert.equal(accounting.input_tokens, 37)
  assert.equal(accounting.output_tokens, 12)
  assert.ok(Number(accounting.charged_micros) < Number(accounting.reserved_micros))
  assert.equal(done.costs.monthly.total, accounting.charged_micros)
  assert.doesNotMatch(streamed, /test-only/)

  const replay = await post(path + '/ai', request)
  assert.equal(replay.status, 200)
  assert.deepEqual(await replay.json(), { mode: 'openai', question: request.question, answer: '<script>学習メモ</script>', costs: done.costs })
  assert.equal(requests.length, 1)
  assert.equal((await post(path + '/ai', { ...request, question: '別の質問' })).status, 409)

  const follow = { clientRequestId: crypto.randomUUID(), prompt: 'reason' }
  assert.equal((await post(path + '/ai', follow)).status, 200)
  assert.equal(JSON.parse(String(requests[1].input)).直近の会話[0].質問, request.question)
  const page = await app.request(origin + path, {}, env)
  assert.match(await page.text(), /&lt;script&gt;学習メモ&lt;\/script&gt;/)

  fail = true
  assert.equal((await post(path + '/ai', { clientRequestId: crypto.randomUUID(), prompt: 'approach' })).status, 502)
  const failed = sqlite.prepare("SELECT charged_micros, reserved_micros FROM ai_requests WHERE state = 'failed'").get()!
  assert.equal(failed.charged_micros, failed.reserved_micros)
  assert.equal((await post(path + '/ai/clear')).status, 200)
  assert.equal((await monthlyCosts(db, 'local-learner', Date.now())).total, 2 * Number(accounting.charged_micros))
  assert.equal((await post(path + '/ai', request)).status, 409)
  assert.equal(sqlite.prepare('SELECT COUNT(question) AS n FROM ai_requests').get()!.n, 0)
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM attempts').get()!.n, 1)
})

test('leaving the page stops SSE but a single inference finishes and can be read only in the original thread', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  seed(sqlite)
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  const tasks: Promise<unknown>[] = []
  const ctx = { waitUntil(task: Promise<unknown>) { tasks.push(task) }, passThroughOnException() {}, props: {} }
  const env: AppEnv['Bindings'] = {
    APP_ENV: 'local', DB: db, ASSETS: { fetch: async () => new Response() }, AI_MODE: 'ergo',
    ERGO_INFERENCE: async (_instructions, _input, _max, signal, onDelta) => {
      await onDelta?.('受信中')
      await waiting
      signal.throwIfAborted()
      await onDelta?.('です')
      return { answer: '**完了**', usage: { input: 100, output: 300 }, incomplete: false }
    },
  }
  const post = (url: string, body: unknown, signal?: AbortSignal) => app.request(origin + url, {
    method: 'POST', signal, body: JSON.stringify(body),
    headers: { Origin: origin, Accept: signal ? 'text/event-stream' : 'application/json', 'Content-Type': 'application/json' },
  }, env, ctx)
  const get = (url: string) => app.request(origin + url, {}, env)
  const second = `/sessions/${sessionId}/items/2`
  for (const item of [path, second]) {
    assert.equal((await post(item + '/answer', { choice: 'イ', clientAttemptId: crypto.randomUUID() })).status, 200)
  }
  const controller = new AbortController()
  const request = { clientRequestId: crypto.randomUUID(), question: '再訪時に表示する質問' }
  const url = path + '/ai/' + request.clientRequestId
  const stream = await post(path + '/ai', request, controller.signal)
  const reader = stream.body!.getReader()
  assert.match(new TextDecoder().decode((await reader.read()).value), /受信中/)
  controller.abort()
  await reader.cancel()
  const pending = await (await get(path)).text()
  assert.match(pending, /再訪時に表示する質問/)
  assert.match(pending, new RegExp(`data-pending="${request.clientRequestId}"`))
  assert.equal((await get(url)).status, 202)
  assert.equal((await post(path + '/ai', request)).status, 409)
  assert.equal((await post(path + '/ai/clear', {})).status, 409)
  assert.equal(tasks.length, 1)
  release()
  await Promise.all(tasks)
  const saved = await get(url)
  assert.equal(saved.status, 200)
  assert.equal((await saved.json() as { answer: string }).answer, '**完了**')
  assert.match(await (await get(path)).text(), /<strong>完了<\/strong>/)
  assert.equal((await get(second + '/ai/' + request.clientRequestId)).status, 404)
  assert.equal((await post(path + '/ai', request)).status, 200)
  assert.equal(tasks.length, 1)
  assert.equal((await post(path + '/ai/clear', {})).status, 200)
  assert.equal((await get(url)).status, 404)
})

test('failed and expired questions remain recoverable, never become AI context, and expire after 30 days', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  seed(sqlite)
  const now = Date.now()
  const failed = crypto.randomUUID()
  const expired = crypto.randomUUID()
  for (const id of [failed, expired]) {
    await reserveRequest(db, {
      userId: 'local-learner', sessionId, position: 1, id, now: now - 180_000, hash: 'test', question: '失敗した質問',
      reserve: 100, promptVersion: 1,
    }, aiConfig(settings)!)
  }
  await finishRequest(db, 'local-learner', failed, now - 175_000, null, null, 100)
  const env: AppEnv['Bindings'] = { ...settings, DB: db, ASSETS: { fetch: async () => new Response() } }
  const post = (url: string, body: unknown) => app.request(origin + url, {
    method: 'POST', body: JSON.stringify(body), headers: { Origin: origin, Accept: 'application/json', 'Content-Type': 'application/json' },
  }, env)
  await post(path + '/answer', { choice: 'イ', clientAttemptId: crypto.randomUUID() })
  const page = await (await app.request(origin + path, {}, env)).text()
  assert.match(page, /<textarea[^>]*>失敗した質問<\/textarea>/)
  assert.doesNotMatch(page, /data-pending=/)
  const poll = await app.request(origin + path + '/ai/' + expired, {}, env)
  assert.deepEqual(await poll.json(), { state: 'failed' })
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    assert.deepEqual(JSON.parse(JSON.parse(String(init.body)).input).直近の会話, [])
    return upstream()
  })
  assert.equal((await post(path + '/ai', { clientRequestId: crypto.randomUUID(), question: '修正した質問' })).status, 200)
  await pruneAi(db, now + 30 * 86_400_000)
  assert.equal(sqlite.prepare("SELECT COUNT(question) AS n FROM ai_requests WHERE state <> 'complete'").get()!.n, 0)
})

test('booklet AI accepts reviewed text after grading and uses the stored choice and official key', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  seed(sqlite, sessionId, 'local-learner', true)
  const prompts: string[] = []
  const env: AppEnv['Bindings'] = {
    APP_ENV: 'local', DB: db, ASSETS: { fetch: async () => new Response() }, AI_MODE: 'ergo',
    ERGO_INFERENCE: async (_, input) => {
      prompts.push(input)
      return { answer: '解説', usage: null, incomplete: false }
    },
  }
  const post = (suffix: string, data: object) => app.request(origin + path + suffix, {
    method: 'POST', headers: { Origin: origin, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }, env)
  const request = { question: '根拠は？', clientRequestId: crypto.randomUUID(), choice: 'エ', correct: 'エ' }
  assert.equal((await post('/ai', { ...request, bookletText: '問題' })).status, 403)
  assert.equal((await post('/answer', { choice: 'ウ', clientAttemptId: crypto.randomUUID() })).status, 200)
  const html = await (await app.request(origin + path, {}, env)).text()
  assert.match(html, /name="bookletText"/)
  for (const bookletText of [undefined, ' ', 'あ'.repeat(901)]) {
    assert.equal((await post('/ai', { ...request, bookletText })).status, 400)
  }
  assert.equal(prompts.length, 0)
  const bookletText = '問題文と選択肢の転記\n補足 "参考"'
  const payload = { ...request, bookletText }
  assert.equal((await post('/ai', payload)).status, 200)
  assert.equal((await post('/ai', payload)).status, 200)
  assert.equal((await post('/ai', { ...payload, bookletText: '別の文章' })).status, 409)
  assert.equal(prompts.length, 1)
  assert.deepEqual(JSON.parse(prompts[0]).教材, {
    出典: '令和2年度 10月 情報処理安全確保支援士試験 午前Ⅱ 問1',
    冊子の転記: bookletText, 公式正答: 'イ', 利用者の回答: 'ウ',
  })
  const estimate = JSON.parse(html.match(/data-ai-costs="([^"]+)"/)![1].replaceAll('&quot;', '"'))
  const saved = sqlite.prepare('SELECT question, reserved_micros FROM ai_requests').get()!
  assert.equal(saved.question, request.question)
  assert.equal(saved.reserved_micros, questionMicros(estimate.quote, request.question, bookletText))
})

test('default reservations allow independent requests beyond 20 per day and $5 per month, once per submission', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  const config = aiConfig({ AI_MODE: 'ergo', ERGO_INFERENCE: async () => { throw new Error() } })!
  const request = {
    userId: 'one', sessionId, position: 1, now: Date.now(), reserve: 300_000, hash: 'test', question: '質問', promptVersion: 1,
  }
  const first = { ...request, id: crypto.randomUUID() }
  assert.equal(await reserveRequest(db, first, config), true)
  assert.equal(await reserveRequest(db, first, config), false)
  for (let position = 2; position <= 22; position++) {
    assert.equal(await reserveRequest(db, { ...request, position, id: crypto.randomUUID() }, config), true)
  }
  const uncapped = aiConfig({ ...settings, AI_DAILY_LIMIT: '0', AI_MONTHLY_BUDGET_USD: '0' })!
  assert.equal(await reserveRequest(db, { ...request, id: crypto.randomUUID() }, uncapped), true)
})

test('monthly estimates count only this learner’s completed replies, with a JST leap-month forecast', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  const config = aiConfig(settings)!
  const now = Date.parse('2028-02-09T15:00:00Z')
  const makeReply = async (userId: string, state: 'complete' | 'failed' | 'pending', cost: number) => {
    const id = crypto.randomUUID()
    await reserveRequest(db, { userId, id, now, sessionId, position: 1, reserve: cost, hash: 'test', question: '質問', promptVersion: 1 }, config)
    if (state !== 'pending') await finishRequest(db, userId, id, now,
      state === 'complete' ? { question: '質問', answer: '回答' } : null, null, cost)
  }
  await makeReply('one', 'complete', 12_000)
  await makeReply('one', 'complete', 8_000)
  await makeReply('one', 'pending', 1_000)
  await makeReply('one', 'failed', 1_000)
  await makeReply('other', 'complete', 1_000)
  assert.deepEqual(await monthlyCosts(db, 'one', now), { total: 20_000, forecast: 58_000 })
  const march = Date.parse('2028-02-29T15:00:00Z')
  assert.deepEqual(await monthlyCosts(db, 'one', march - 1), { total: 20_000, forecast: 20_000 })
  assert.deepEqual(await monthlyCosts(db, 'one', march), { total: 0, forecast: 0 })
})

test('explicit JST daily and shared monthly caps remain available', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  const start = Date.parse('2026-11-30T14:57:00Z')
  const config = aiConfig({ ...settings, AI_DAILY_LIMIT: '1', AI_MONTHLY_BUDGET_USD: '0.01' })!
  const reserve = (userId: string, now: number, micros = 6000) => reserveRequest(db, {
    userId, now, sessionId, position: 1, reserve: micros, id: crypto.randomUUID(), hash: 'test', question: '質問', promptVersion: 1,
  }, config)
  assert.deepEqual(await Promise.all([reserve('one', start), reserve('one', start)]), [true, false])
  assert.equal(await reserve('one', start + 120_000, 1000), false)
  assert.equal(await reserve('two', start, 5000), false)
  assert.equal(await reserve('two', start, 4000), true)
  assert.equal(await reserve('one', start + 180_000), true)

  sqlite.prepare("UPDATE ai_requests SET state = 'complete', question = '質問', answer = '回答', finished_at = ?")
    .run(start)
  await pruneAi(db, start + 30 * 86_400_000)
  assert.equal(sqlite.prepare('SELECT COUNT(question) AS n FROM ai_requests').get()!.n, 0)
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM ai_requests').get()!.n, 3)
})
