import type { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime'
import { SignatureV4 } from '@smithy/signature-v4'
import { BedrockUnavailable, ergoModel, type ErgoInference } from '../ai/config'
import { readResponseStream } from '../ai/responses'
import { sourceDomains, WebResults } from '../ai/web'

// The Bedrock runtime Responses endpoint accepts the task role's SigV4 credentials.
// Search and cached page retrieval stay in Bedrock. Do not follow HTTP redirects.
export function webInference(client: BedrockRuntimeClient, region: string): ErgoInference {
  const { credentials, sha256 } = client.config
  const signer = new SignatureV4({ credentials, sha256, region, service: 'bedrock' })
  const hostname = `bedrock-runtime.${region}.amazonaws.com`
  const path = '/openai/v1/responses'
  return async (instructions, input, limit, signal, onDelta) => {
    const body = JSON.stringify({
      model: ergoModel, instructions, input, store: false, stream: true, max_output_tokens: limit,
      tools: [{
        type: 'web_search', external_web_access: false, search_context_size: 'low',
        filters: { allowed_domains: sourceDomains },
      }],
    })
    const { headers } = await signer.sign({
      method: 'POST', protocol: 'https:', hostname, path, body,
      headers: { host: hostname, 'content-type': 'application/json', accept: 'text/event-stream' },
    })
    const response = await fetch(`https://${hostname}${path}`, { method: 'POST', headers, body, signal, redirect: 'manual' })
    // Only a pre-stream rejection is safe to retry with the configured Nova model.
    if (response.status === 429 || response.status === 503) {
      await response.body?.cancel()
      throw new BedrockUnavailable()
    }
    return readResponseStream(response, onDelta, new WebResults())
  }
}
