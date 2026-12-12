import assert from 'node:assert/strict'
import test from 'node:test'
import { BedrockRuntimeClient, ConverseStreamCommand, InternalServerException, type ConverseStreamOutput } from '@aws-sdk/client-bedrock-runtime'
import { ergoInference } from '../src/aws/ergo'
import { aiConfig } from '../src/ai/config'
import { costMicros, estimatedCost, explain, inputQuote } from '../src/ai/responses'
import { questionMicros, usd } from '../src/ai/pricing'

test('Ergo streams visible text, budgets reasoning tokens and records reported usage', async t => {
  const client = new BedrockRuntimeClient({ region: 'us-east-2' })
  let events: ConverseStreamOutput[] = [
    { contentBlockDelta: { contentBlockIndex: 0, delta: { reasoningContent: { text: 'internal' } } } },
    { contentBlockDelta: { contentBlockIndex: 1, delta: { text: '解説' } } },
    { messageStop: { stopReason: 'end_turn' } },
    { metadata: { usage: { inputTokens: 120, outputTokens: 153, totalTokens: 273 }, metrics: { latencyMs: 300 } } },
  ]
  t.mock.method(client, 'send', async (command: ConverseStreamCommand) => {
    assert.equal(command.input.modelId, 'us.amazon.ergo-1.0')
    assert.equal(command.input.inferenceConfig?.maxTokens, 8192)
    return { stream: (async function* () { yield* events })() }
  })
  const config = aiConfig({ AI_MODE: 'ergo', ERGO_INFERENCE: ergoInference(client) })!
  assert.ok(estimatedCost(config, 'test') >= 8192 * 3.3)
  const deltas: string[] = []
  const result = await explain(config, 'test', new AbortController().signal, async text => { deltas.push(text) })
  assert.deepEqual(deltas, ['解説'])
  assert.equal(result.answer, '解説')
  assert.equal(result.incomplete, false)
  assert.equal(costMicros(config, result.usage!), 637)
  events[3] = { metadata: { usage: {
    inputTokens: 100, outputTokens: 100, cacheReadInputTokens: 1000, cacheWriteInputTokens: 2000, totalTokens: 3200,
  }, metrics: { latencyMs: 300 } } }
  const cached = await explain(config, 'test', new AbortController().signal)
  assert.equal(costMicros(config, cached.usage!), 3223)
  const extraInput = 'a'.repeat(8000)
  assert.equal(estimatedCost(config, extraInput) - estimatedCost(config, ''), 11000)
  const prompt = (質問: string) => JSON.stringify({ 教材: '問題', 直近の会話: ['質問', '答え'], 質問 })
  const draft = '絵文字📝と"引用"\n改行'
  const preview = questionMicros(inputQuote(config, prompt('')), draft)
  assert.equal(preview, estimatedCost(config, prompt(draft)))
  assert.equal(usd(34), '<$0.0001')
  assert.equal(usd(7700), '$0.0077')
  events = [{ internalServerException: new InternalServerException({ message: 'unavailable', $metadata: {} }) }]
  await assert.rejects(explain(config, 'test', new AbortController().signal))
})
