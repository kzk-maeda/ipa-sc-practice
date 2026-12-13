import {
  BedrockRuntimeClient, ConverseStreamCommand, ModelNotReadyException, ServiceUnavailableException, ThrottlingException,
} from '@aws-sdk/client-bedrock-runtime'
import { BedrockUnavailable, ergoModel, type ErgoInference } from '../ai/config'

export function ergoInference(client: BedrockRuntimeClient, modelId = ergoModel): ErgoInference {
  return async (instructions, input, limit, signal, onDelta) => {
    const command = new ConverseStreamCommand({
      modelId,
      system: [{ text: instructions }],
      messages: [{ role: 'user', content: [{ text: input }] }],
      inferenceConfig: { maxTokens: limit },
    })
    // Once a stream starts, even an empty stream can represent billable work.
    // Only explicit rejections before the response are eligible for a second model.
    let result
    try {
      result = await client.send(command, { abortSignal: signal })
    } catch (error) {
      if (error instanceof ThrottlingException || error instanceof ServiceUnavailableException ||
        error instanceof ModelNotReadyException) throw new BedrockUnavailable()
      throw error
    }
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
