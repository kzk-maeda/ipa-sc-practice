import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import {
  AccessDeniedException, BedrockRuntimeClient, ConverseStreamCommand, ModelNotReadyException,
  ServiceUnavailableException, ThrottlingException, type ConverseStreamOutput,
} from '@aws-sdk/client-bedrock-runtime'
import { completeQuestion } from '../src/ai/ask'
import { aiConfig, ergoModel } from '../src/ai/config'
import { questionMicros } from '../src/ai/pricing'
import { estimatedCost, inputQuote } from '../src/ai/responses'
import { monthlyCosts, previousRequest, recentTurns, reserveRequest } from '../src/ai/store'
import { bedrockBindings } from '../src/aws/bedrock'
import { database } from './ai-database'

// Deliberately expensive fixture. These prices must never become defaults.
const nova = {
  model: 'us.amazon.nova-lite-v1:0', maxOutputTokens: 2048,
  inputRate: 2, outputRate: 16, cacheReadRate: 1, cacheWriteRate: 3,
}
const settings = JSON.stringify(nova)
const region = 'us-east-2'
const thread = { userId: 'private-user', sessionId: 'private-session', position: 1 }
const question = '質問です'
const input = JSON.stringify({ 質問: question })
const error = { message: 'unavailable', $metadata: {} }
const delta: ConverseStreamOutput = { contentBlockDelta: { contentBlockIndex: 0, delta: { text: '解説' } } }
const stop: ConverseStreamOutput = { messageStop: { stopReason: 'end_turn' } }

function setup(t: TestContext, enabled = true) {
  const { sqlite, db } = database()
  t.after(() => sqlite.close())
  const config = aiConfig(bedrockBindings(region, enabled ? settings : undefined))!
  const reserve = estimatedCost(config, input)
  const deltas: string[] = []
  const submit = async () => {
    const request = { ...thread, id: crypto.randomUUID(), question, reserve, hash: 'hash', now: Date.now(), promptVersion: 2 }
    assert.ok(await reserveRequest(db, request, config))
    const result = await completeQuestion(db, thread, request.id, question, input, reserve, config, async text => { deltas.push(text) })
    const row = sqlite.prepare('SELECT * FROM ai_requests WHERE id = ?').get(request.id)!
    return { request, result, row }
  }
  return { db, config, reserve, deltas, submit }
}

test('Bedrock fallback requires a US Amazon Nova profile, token limit and explicit prices', () => {
  assert.equal(bedrockBindings(region).BEDROCK_FALLBACK, undefined)
  for (const invalid of [
    { model: 'us.amazon.nova-*' }, { model: 'global.amazon.nova-lite-v1:0' }, { model: 'us.other.provider:0' },
    { inputRate: 0 }, { cacheWriteRate: undefined }, { maxOutputTokens: 8193 }, { maxOutputTokens: 1.5 },
  ]) {
    assert.throws(() => bedrockBindings(region, JSON.stringify({ ...nova, ...invalid })), /Invalid BEDROCK_FALLBACK/)
  }
  assert.throws(() => bedrockBindings(region, 'not JSON'), /Invalid BEDROCK_FALLBACK/)
})

test('one Bedrock rejection switches once, using the same deadline, one reservation and actual Nova prices', async t => {
  const { db, config, reserve, deltas, submit } = setup(t)
  const calls: { command: ConverseStreamCommand; signal: AbortSignal; attempts: number }[] = []
  t.mock.method(BedrockRuntimeClient.prototype, 'send', async function (
    this: BedrockRuntimeClient, command: ConverseStreamCommand, { abortSignal }: { abortSignal: AbortSignal },
  ) {
    calls.push({ command, signal: abortSignal, attempts: await this.config.maxAttempts() })
    if (calls.length === 1) throw new ThrottlingException(error)
    return { stream: [delta, stop, { metadata: { usage: {
      inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 10, cacheWriteInputTokens: 5,
    } } }] }
  })
  const primary = aiConfig(bedrockBindings(region))!
  const primaryCost = estimatedCost(primary, input)
  assert.ok(primaryCost < reserve)
  assert.equal(reserve, Math.ceil(inputQuote(config, input).fallback!.baseMicros))
  assert.equal(reserve, questionMicros(inputQuote(config, JSON.stringify({ 質問: '' })), question))
  const request = { ...thread, id: 'limited', question, reserve, hash: 'hash', now: Date.now(), promptVersion: 2 }
  assert.equal(await reserveRequest(db, request, { ...config, monthlyBudgetMicros: primaryCost }), false)
  const { request: sent, result, row } = await submit()
  assert.ok('reply' in result)
  assert.equal(result.reply.model, nova.model)
  assert.deepEqual(deltas, ['解説'])
  assert.deepEqual(calls.map(c => c.attempts), [1, 1])
  assert.equal(calls[0].signal, calls[1].signal)
  const [first, second] = calls.map(c => c.command.input)
  assert.equal(first.modelId, ergoModel)
  assert.deepEqual(second, { ...first, modelId: nova.model, inferenceConfig: { maxTokens: nova.maxOutputTokens } })
  assert.doesNotMatch(JSON.stringify(second), /private-session|private-user/)
  assert.equal(row.model, nova.model)
  assert.equal(row.reserved_micros, reserve)
  assert.equal(row.charged_micros, 545)
  assert.equal((await monthlyCosts(db, thread.userId, sent.now)).total, 545)
  assert.equal((await previousRequest(db, thread.userId, sent.id, sent.now))?.model, nova.model)
  assert.equal((await recentTurns(db, thread, sent.now))[0].model, nova.model)
  assert.equal(await reserveRequest(db, sent, config), false)
})

test('Ergo success settles only its own estimate when usage is missing', async t => {
  const { submit, reserve } = setup(t)
  const send = t.mock.method(BedrockRuntimeClient.prototype, 'send', async () => ({ stream: [delta, stop] }))
  const { row } = await submit()
  assert.equal(send.mock.callCount(), 1)
  assert.equal(row.state, 'complete')
  assert.equal(row.model, ergoModel)
  assert.equal(row.charged_micros, estimatedCost(aiConfig(bedrockBindings(region))!, input))
  assert.notEqual(row.charged_micros, reserve)
})

test('no retry on authorization failures, ambiguous network errors or an accepted stream, even without text', async t => {
  const { submit, deltas } = setup(t)
  const failures = [
    () => { throw new AccessDeniedException(error) },
    () => { throw new Error('connection lost') },
    () => ({ stream: [{ throttlingException: new ThrottlingException(error) }] }),
    () => ({ stream: [delta, { serviceUnavailableException: new ServiceUnavailableException(error) }] }),
  ]
  for (const failure of failures) {
    const send = t.mock.method(BedrockRuntimeClient.prototype, 'send', async () => failure())
    const { result, row } = await submit()
    assert.deepEqual(result, { problem: 'provider' })
    assert.equal(send.mock.callCount(), 1)
    assert.equal(row.model, ergoModel)
    assert.equal(row.state, 'failed')
    send.mock.restore()
  }
  assert.deepEqual(deltas, ['解説'])
})

test('no additional attempts when fallback is off or both models reject the request', async t => {
  const attempts: (string | undefined)[] = []
  t.mock.method(BedrockRuntimeClient.prototype, 'send', async (command: ConverseStreamCommand) => {
    attempts.push(command.input.modelId)
    if (command.input.modelId === ergoModel) throw new ServiceUnavailableException(error)
    throw new ModelNotReadyException(error)
  })
  assert.deepEqual((await setup(t, false).submit()).result, { problem: 'provider' })
  assert.deepEqual(attempts, [ergoModel])
  const { result, row } = await setup(t).submit()
  assert.deepEqual(result, { problem: 'provider' })
  assert.deepEqual(attempts, [ergoModel, ergoModel, nova.model])
  assert.equal(row.model, nova.model)
  assert.equal(row.charged_micros, row.reserved_micros)
})
