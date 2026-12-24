import type { WebEvidence } from './web'

export const maxQuestionLength = 1500
export const maxBookletText = 900
export const historyLimit = 6

export const presetQuestions = {
  reason: '公式正答が正しい理由を説明してください。',
  approach: 'この問題の解き方を順に説明してください。計算問題なら途中式も示してください。',
  alternatives: 'ほかの選択肢が適切でない理由をそれぞれ説明してください。',
} as const

export type Usage = { input: number; output: number; cacheReadInput?: number; cacheWriteInput?: number }

export type InferenceResult = {
  answer: string; usage: Usage | null; incomplete: boolean; web?: WebEvidence
}
export type ErgoInference = (instructions: string, input: string, limit: number, signal: AbortSignal,
  onDelta?: (delta: string) => Promise<void>) => Promise<InferenceResult>

export const ergoModel = 'us.amazon.ergo-1.0'
export class BedrockUnavailable extends Error {}
export type BedrockModel = {
  model: string
  infer: ErgoInference
  inputRate: number
  outputRate: number
  cacheReadRate: number
  cacheWriteRate: number
  maxOutputTokens: number
}

export type AiBindings = {
  REVIEW_INFERENCE?: import('./recommend').ReviewInference
  ERGO_INFERENCE?: ErgoInference
  ERGO_WEB_INFERENCE?: ErgoInference
  BEDROCK_FALLBACK?: BedrockModel
  AI_MODE?: string
  OPENAI_API_KEY?: string
  OPENAI_MODEL?: string
  AI_DAILY_LIMIT?: string
  AI_MONTHLY_BUDGET_USD?: string
  AI_INPUT_USD_PER_MILLION?: string
  AI_OUTPUT_USD_PER_MILLION?: string
}

type Provider = { provider: 'openai'; apiKey: string } |
  { provider: 'ergo'; infer: ErgoInference; webSearch?: boolean; cacheReadRate: number; cacheWriteRate: number; fallback?: BedrockModel }

export type AiConfig = Provider & {
  responseTimeoutMs: number
  maxOutputTokens: number
  model: string
  dailyLimit: number
  monthlyBudgetMicros: number
  inputRate: number
  outputRate: number
}

function positive(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : NaN
}

export function aiConfig(env: AiBindings): AiConfig | null {
  let provider: Provider
  let model: string
  let inputPrice: number
  let outputPrice: number
  if (env.AI_MODE === 'ergo' && env.ERGO_INFERENCE) {
    provider = { provider: 'ergo', infer: env.ERGO_INFERENCE, cacheReadRate: 0.033, cacheWriteRate: 1.375, fallback: env.BEDROCK_FALLBACK }
    model = ergoModel
    inputPrice = 1.1
    outputPrice = 3.3
  } else if (env.AI_MODE === 'openai' && env.OPENAI_API_KEY?.trim()) {
    provider = { provider: 'openai', apiKey: env.OPENAI_API_KEY.trim() }
    model = env.OPENAI_MODEL?.trim() || 'gpt-4.1-mini'
    inputPrice = model === 'gpt-4.1-mini' ? 0.4 : NaN
    outputPrice = model === 'gpt-4.1-mini' ? 1.6 : NaN
  } else {
    return null
  }
  const inputRate = positive(env.AI_INPUT_USD_PER_MILLION, inputPrice)
  const outputRate = positive(env.AI_OUTPUT_USD_PER_MILLION, outputPrice)
  // No spending or daily cap unless the operator explicitly sets one.
  const dailyLimit = Number(env.AI_DAILY_LIMIT ?? 0)
  const budget = Number(env.AI_MONTHLY_BUDGET_USD ?? 0)
  const monthlyBudgetMicros = Math.floor(budget * 1_000_000)
  if (!Number.isFinite(inputRate) || !Number.isFinite(outputRate) || !Number.isSafeInteger(dailyLimit) ||
    dailyLimit < 0 || !Number.isSafeInteger(monthlyBudgetMicros) || (budget !== 0 && monthlyBudgetMicros < 1)) return null
  return {
    ...provider, model, inputRate, outputRate, dailyLimit, monthlyBudgetMicros,
    maxOutputTokens: provider.provider === 'ergo' ? 8192 : 800,
    responseTimeoutMs: provider.provider === 'ergo' ? 90_000 : 35_000,
  }
}

// Only the post-answer chat may enable search. The monthly reservation can't bound
// a variable number of tool calls, so capped deployments keep text-only inference.
export function explanationConfig(env: AiBindings): AiConfig | null {
  const config = aiConfig(env)
  if (config?.provider === 'ergo' && env.ERGO_WEB_INFERENCE && !config.monthlyBudgetMicros) {
    return { ...config, infer: env.ERGO_WEB_INFERENCE, webSearch: true }
  }
  return config
}

export function questionText(input: Record<string, unknown>) {
  if (typeof input.prompt === 'string' && Object.hasOwn(presetQuestions, input.prompt)) {
    return presetQuestions[input.prompt as keyof typeof presetQuestions]
  }
  if (typeof input.question !== 'string') return null
  const question = input.question.trim()
  return question && [...question].length <= maxQuestionLength ? question : null
}
