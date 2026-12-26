import assert from 'node:assert/strict'
import test from 'node:test'
import { BedrockRuntimeClient, ConverseStreamCommand } from '@aws-sdk/client-bedrock-runtime'
import { ergoModel, type Usage } from '../src/ai/config'
import { studyTools } from '../src/ai/review-tools'
import { strandsReview } from '../src/aws/strands-review'
import { getExam } from '../src/corpus/catalog'
import { database } from './ai-database'

const form = getExam('a2:2025:autumn')!
const names = ['getProgress', 'listReviewItems', 'findLessons']
const pick = { practice: '', lesson: 'L1', advice: '登録局の役割を確認します。' }
const usage = { inputTokens: 120, outputTokens: 80, totalTokens: 245, cacheReadInputTokens: 40, cacheWriteInputTokens: 5 }

function stream(tools: string[], text = JSON.stringify(pick)) {
  return { stream: [
    { messageStart: { role: 'assistant' } },
    ...tools.flatMap((name, contentBlockIndex) => [
      { contentBlockStart: { contentBlockIndex, start: { toolUse: { name, toolUseId: 'tool' + contentBlockIndex } } } },
      { contentBlockDelta: { contentBlockIndex, delta: { toolUse: { input: '{}' } } } },
      { contentBlockStop: { contentBlockIndex } },
    ]),
    ...tools.length ? [] : [
      { contentBlockDelta: { contentBlockIndex: 0, delta: { text } } },
      { contentBlockStop: { contentBlockIndex: 0 } },
    ],
    { messageStop: { stopReason: tools.length ? 'tool_use' : 'end_turn' } },
    { metadata: { usage, metrics: { latencyMs: 10 } } },
  ] }
}

test('Strands calls only the three study tools, returns final JSON and records each Bedrock turn', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const snapshot = await studyTools(db, 'learner', form, form.items[3], Date.now())
  let calls = 0
  t.mock.method(BedrockRuntimeClient.prototype, 'send', async function (this: BedrockRuntimeClient,
    command: ConverseStreamCommand, options: { abortSignal: AbortSignal }) {
    assert.ok(command instanceof ConverseStreamCommand)
    assert.ok(options.abortSignal)
    assert.equal(await this.config.maxAttempts(), 1)
    assert.equal(command.input.modelId, ergoModel)
    assert.deepEqual(command.input.toolConfig?.tools?.map(t => t.toolSpec?.name).sort(), [...names].sort())
    if (++calls === 1) return stream(names)
    assert.match(JSON.stringify(command.input.messages?.at(-1)), /PKI/)
    return stream([])
  })
  const steps: (Usage | null)[] = []
  const suggestion = await strandsReview('us-east-2')('{}', snapshot.tools, AbortSignal.timeout(5000), async u => { steps.push(u) })
  assert.deepEqual(suggestion, pick)
  assert.equal(calls, 2)
  assert.equal(snapshot.resolve(suggestion).fallback, false)
  assert.deepEqual(steps, Array(2).fill({ input: 120, output: 80, cacheReadInput: 40, cacheWriteInput: 5 }))
})

test('Strands stops after three turns, four tool reads, or a failed request without retries', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const { tools } = await studyTools(db, 'learner', form, form.items[3], Date.now())
  const reads = t.mock.method(tools, 'getProgress')
  let mode = 'turns'
  const sends = t.mock.method(BedrockRuntimeClient.prototype, 'send', async () => {
    if (mode === 'failure') throw new Error('no response')
    if (mode === 'invalid') return stream([], '{"lesson":"L1","practice":"","advice":"https://example.org"}')
    return stream(Array(mode === 'tools' ? 5 : 1).fill('getProgress'))
  })
  for (mode of ['turns', 'tools', 'failure', 'invalid']) {
    sends.mock.resetCalls()
    reads.mock.resetCalls()
    const steps: (Usage | null)[] = []
    await assert.rejects(strandsReview('us-east-2')('{}', tools, AbortSignal.timeout(5000), async u => { steps.push(u) }))
    if (mode === 'tools') {
      assert.equal(reads.mock.callCount(), 4)
      assert.equal(sends.mock.callCount(), 1)
    }
    if (mode === 'turns') assert.equal(sends.mock.callCount(), 3)
    if (mode === 'failure') assert.deepEqual(steps, [null])
    assert.equal(steps.length, sends.mock.callCount())
  }
})
