import { BedrockRuntimeClient, ConverseStreamCommand } from '@aws-sdk/client-bedrock-runtime'
import type { ErgoInference } from '../ai/config'

export function ergoInference(client: BedrockRuntimeClient): ErgoInference {
  return async (instructions, input, limit, signal, onDelta) => {
    const result = await client.send(new ConverseStreamCommand({
      modelId: 'us.amazon.ergo-1.0',
      system: [{ text: instructions }],
      messages: [{ role: 'user', content: [{ text: input }] }],
      inferenceConfig: { maxTokens: limit },
    }), { abortSignal: signal })
    if (!result.stream) throw new Error('Missing Bedrock stream')
    let answer = ''
    let stop: string | undefined
    let usage = null
    for await (const event of result.stream) {
      if (Object.keys(event).some(key => key.endsWith('Exception'))) throw new Error('Bedrock stream failed')
      const delta = event.contentBlockDelta?.delta?.text
      if (delta) {
        answer += delta
        if (onDelta) await onDelta(delta)
      }
      if (event.messageStop) stop = event.messageStop.stopReason
      const tokens = event.metadata?.usage
      if (tokens?.inputTokens != null && tokens.outputTokens != null) {
        const counts = {
          input: tokens.inputTokens, output: tokens.outputTokens,
          cacheReadInput: tokens.cacheReadInputTokens ?? 0, cacheWriteInput: tokens.cacheWriteInputTokens ?? 0,
        }
        usage = Object.values(counts).every(count => Number.isSafeInteger(count) && count >= 0) ? counts : null
      }
    }
    if (!answer.trim() || !stop || !['end_turn', 'stop_sequence', 'max_tokens'].includes(stop)) {
      throw new Error('Incomplete Bedrock stream')
    }
    return { answer, usage, incomplete: stop === 'max_tokens' }
  }
}
