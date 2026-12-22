import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime'
import type { AiBindings, BedrockModel } from '../ai/config'
import { ergoInference } from './ergo'
import { webInference } from './web-search'

function parseFallback(value: string): Omit<BedrockModel, 'infer'> {
  const invalid = new Error('Invalid BEDROCK_FALLBACK configuration')
  let settings
  try { settings = JSON.parse(value) } catch { throw invalid }
  const { model, maxOutputTokens, inputRate, outputRate, cacheReadRate, cacheWriteRate } = settings ?? {}
  if (typeof model !== 'string' || !/^us\.amazon\.nova-[a-z0-9-]+:[0-9]+$/.test(model) ||
    !Number.isInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192 ||
    ![inputRate, outputRate, cacheReadRate, cacheWriteRate].every(rate => Number.isFinite(rate) && rate > 0)) throw invalid
  return { model, maxOutputTokens, inputRate, outputRate, cacheReadRate, cacheWriteRate }
}

export function bedrockBindings(region: string, settings?: string, webSearch = false): AiBindings {
  const fallback = settings === undefined ? undefined : parseFallback(settings)
  // In fallback mode the application owns retries. Keep the original SDK
  // retry policy in deployments which have not opted in.
  const client = new BedrockRuntimeClient(fallback ? { region, maxAttempts: 1 } : { region })
  return {
    AI_MODE: 'ergo',
    ERGO_INFERENCE: ergoInference(client),
    ERGO_WEB_INFERENCE: webSearch ? webInference(client, region) : undefined,
    BEDROCK_FALLBACK: fallback && { ...fallback, infer: ergoInference(client, fallback.model) },
  }
}
