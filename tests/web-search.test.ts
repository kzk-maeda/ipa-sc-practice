import assert from 'node:assert/strict'
import test from 'node:test'
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime'
import { aiConfig, BedrockUnavailable, ergoModel, explanationConfig } from '../src/ai/config'
import { renderAnswer } from '../src/ai/markdown'
import { explain, inputQuote, readResponseStream } from '../src/ai/responses'
import { WebResults } from '../src/ai/web'
import { bedrockBindings } from '../src/aws/bedrock'
import { webInference } from '../src/aws/web-search'
import { app } from '../src/index'
import { completeQuestion } from '../src/ai/ask'
import { reserveRequest } from '../src/ai/store'
import { database } from './ai-database'

const region = 'us-east-2'
const client = new BedrockRuntimeClient({ region, credentials: { accessKeyId: 'test', secretAccessKey: 'test-only' } })
const citation = { type: 'url_citation', title: 'IPA <資料>', url: 'https://www.ipa.go.jp/shiken/' }
const call = { type: 'web_search_call', id: 'ws_a', status: 'completed' }
const delta = { type: 'response.output_text.delta', delta: '出題時の**正答**。([www.ipa.go.jp](https://www.ipa.go.jp/shiken/))' }
const completed = { type: 'response.completed', response: {
  usage: { input_tokens: 100, output_tokens: 10, input_tokens_details: { cached_tokens: 20 } },
} }
function events(...rows: unknown[]) {
  return new Response(rows.map(row => 'data: ' + JSON.stringify(row) + '\n\n').join(''))
}

test('only uncapped AWS explanation chat opts into search, never answer feedback', () => {
  const env = bedrockBindings(region, undefined, true)
  assert.equal(bedrockBindings(region).ERGO_WEB_INFERENCE, undefined)
  assert.equal(inputQuote(aiConfig(env)!, '').webSearchMicros, undefined)
  assert.equal(inputQuote(explanationConfig(env)!, '').webSearchMicros, 12000)
  assert.equal(inputQuote(explanationConfig({ ...env, AI_MONTHLY_BUDGET_USD: '1' })!, '').webSearchMicros, undefined)
})

test('signed Bedrock search streams, stores citations separately, and charges distinct calls once', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  const env = {
    APP_ENV: 'local', ...bedrockBindings(region), ERGO_WEB_INFERENCE: webInference(client, region),
    DB: db, ASSETS: { fetch: async () => new Response() },
  }
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    requests++
    assert.equal(url, 'https://bedrock-runtime.us-east-2.amazonaws.com/openai/v1/responses')
    assert.equal(init.redirect, 'manual')
    assert.match(new Headers(init.headers).get('authorization')!, /AWS4-HMAC-SHA256 .*us-east-2\/bedrock\/aws4_request/)
    const body = JSON.parse(String(init.body))
    assert.equal(body.model, ergoModel)
    assert.equal(body.store, false)
    assert.equal(body.stream, true)
    assert.equal(body.tools.length, 1)
    const [tool] = body.tools
    assert.equal(tool.type, 'web_search')
    assert.ok(tool.filters.allowed_domains.includes('laws.e-gov.go.jp'))
    assert.equal(tool.external_web_access, false)
    assert.match(body.instructions, /教材だけで説明できる内容は検索せず/)
    assert.match(body.instructions, /出題当時/)
    assert.doesNotMatch(body.input, /local-learner/)
    return events(
      { type: 'response.web_search_call.completed', item_id: call.id },
      { type: 'response.output_item.done', item: call }, delta,
      { type: 'response.output_text.annotation.added', annotation: citation },
      { ...completed, response: { ...completed.response, output: [
        call, { ...call, id: 'ws_b' },
        { type: 'message', content: [{ type: 'output_text', annotations: [citation,
          { ...citation, title: 'RFC', url: 'https://www.rfc-editor.org/' },
          { ...citation, url: 'https://ipa.go.jp.example.org/' },
        ] }] },
      ] } },
    )
  })
  const origin = 'http://localhost'
  const post = (path: string, data: object, accept = 'application/json') => app.request(origin + path, {
    method: 'POST', headers: { Origin: origin, Accept: accept, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }, env)
  const clientSessionId = crypto.randomUUID()
  const item = `/sessions/${clientSessionId}/items/1`
  assert.equal((await post('/sessions', { formId: 'a1:2025:spring', clientSessionId })).status, 200)
  assert.equal((await post(item + '/answer', { choice: 'イ', clientAttemptId: crypto.randomUUID() })).status, 200)
  const request = { clientRequestId: crypto.randomUUID(), question: '出典を教えてください。' }
  const stream = await (await post(item + '/ai', request, 'text/event-stream')).text()
  assert.match(stream, /event: delta/)
  const done = JSON.parse(stream.split('event: done')[1].split('data: ')[1].trim())
  assert.equal(done.costs.monthly.total, 24122)
  assert.equal(done.web.calls, 2)
  assert.deepEqual(done.web.sources.map((s: { url: string }) => s.url), [citation.url, 'https://www.rfc-editor.org/'])
  const poll = await app.request(origin + item + '/ai/' + request.clientRequestId, {}, env)
  const replay = await post(item + '/ai', request)
  for (const reply of [poll, replay]) assert.deepEqual((await reply.json<{ web: unknown }>()).web, done.web)
  const html = await (await app.request(origin + item, {}, env)).text()
  assert.match(html, /href="https:\/\/www.ipa.go.jp\/shiken\/"/)
  assert.match(html, /IPA &lt;資料&gt;/)
  assert.doesNotMatch(html, /ipa.go.jp.example.org/)
  assert.equal(requests, 1)
  assert.equal((await post(item + '/ai/clear', {})).status, 200)
  assert.equal(sqlite.prepare('SELECT web_evidence FROM ai_requests').get()!.web_evidence, null)
})

test('searchless answers, empty results and untrusted citations cannot create source links', async () => {
  for (const url of ['javascript:alert(1)', 'https://ipa.go.jp@evil.com/', 'https://evil.com@ipa.go.jp/', 'http://ipa.go.jp/',
    'https://evilipa.go.jp/', 'https://ipa.go.jp:444/', 'file:///tmp', 'data:text/html,hello']) {
    const web = new WebResults()
    web.addAnnotation({ ...citation, url })
    assert.deepEqual(web.result(), { calls: 0, sources: [] })
  }
  const plain = await readResponseStream(events(delta, completed), undefined, new WebResults())
  assert.deepEqual(plain.web, { sources: [], calls: 0 })
  assert.doesNotMatch(renderAnswer(plain.answer, plain.web), /<a /)
  const empty = await readResponseStream(events({ type: 'response.web_search_call.completed', item_id: call.id }, delta, completed),
    undefined, new WebResults())
  assert.deepEqual(empty.web, { calls: 1, sources: [] })
  assert.match(renderAnswer(empty.answer, empty.web), /参照できる出典はありません/)
  const annotated = await readResponseStream(events(delta, { type: 'response.output_text.annotation.added', annotation: citation },
    completed), undefined, new WebResults())
  assert.equal(annotated.web?.calls, 1)
  assert.match(renderAnswer(annotated.answer, annotated.web), /<strong>正答<\/strong>。\[1\]/)
})

test('only pre-stream throttling and unavailability permit fallback', async t => {
  const config = explanationConfig({ ...bedrockBindings(region), ERGO_WEB_INFERENCE: webInference(client, region) })!
  const run = () => explain(config, '{}', new AbortController().signal)
  let status = 429
  t.mock.method(globalThis, 'fetch', async () => status === 200 ? events(delta, { type: 'response.failed' }) : new Response('', { status }))
  await assert.rejects(run, BedrockUnavailable)
  status = 503
  await assert.rejects(run, BedrockUnavailable)
  for (status of [403, 500, 200]) await assert.rejects(run, error => error instanceof Error && !(error instanceof BedrockUnavailable))
})

test('a Nova fallback reports that it could not search and incurs no web fee', async t => {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  const config = explanationConfig({
    ...bedrockBindings(region), ERGO_WEB_INFERENCE: async () => { throw new BedrockUnavailable() },
    BEDROCK_FALLBACK: {
      model: 'us.amazon.nova-lite-v1:0', maxOutputTokens: 100, inputRate: 1, outputRate: 2, cacheReadRate: 1, cacheWriteRate: 1,
      infer: async instructions => {
        assert.doesNotMatch(instructions, /Web検索/)
        return { answer: '解説', usage: { input: 45, output: 20 }, incomplete: false }
      },
    },
  })!
  const thread = { userId: 'test', sessionId: crypto.randomUUID(), position: 1 }
  const request = { ...thread, id: crypto.randomUUID(), now: Date.now(), hash: 'test', question: '質問', reserve: 30000, promptVersion: 4 }
  assert.ok(await reserveRequest(db, request, config))
  const result = await completeQuestion(db, thread, request.id, request.question, '{}', request.reserve, config)
  assert.ok('reply' in result)
  assert.match(renderAnswer(result.reply.answer, result.reply.web), /検索なしで回答/)
  assert.equal(sqlite.prepare('SELECT charged_micros FROM ai_requests').get()!.charged_micros, 85)
})
