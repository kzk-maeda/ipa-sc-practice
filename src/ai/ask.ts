import type { Database } from '../database'
import { BedrockUnavailable, maxBookletText, type AiConfig } from './config'
import { webSearchMicros, type AiCosts } from './pricing'
import { costMicros, estimatedCost, explain } from './responses'
import { finishRequest, type AiTurn, type ChatTurn, type Thread } from './store'

export const aiMessages = {
  invalid: '1,500文字以内の質問を入力してください。',
  booklet: `問題文と選択肢を${maxBookletText}字以内で入力してください。`,
  config: 'AIの設定を確認してください。',
  quota: '設定されたAIの利用回数または予算の上限に達しました。',
  pending: 'この質問に回答中です。時間をおいてお試しください。',
  conflict: '同じ送信IDで異なる質問を送れません。画面を開き直してください。',
  gone: 'この応答は再表示できません。新しい質問として送信してください。',
  provider: 'AIの応答を受け取れませんでした。時間をおいてお試しください。',
  storage: 'AIの応答を保存できませんでした。再度お試しください。',
} as const
export type AiProblem = keyof typeof aiMessages
export type AiReply = AiTurn & { model: string; incomplete?: boolean; costs?: AiCosts }

export type AiPanel =
  | { mode: 'stub'; hint?: import('./stub').StubPrompt }
  | { mode: 'openai' | 'ergo'; turns: ChatTurn[]; notice?: string; costs?: AiCosts }

export async function completeQuestion(
  db: Database, thread: Thread, id: string, question: string, input: string, reserve: number,
  config: AiConfig, onDelta?: (delta: string) => Promise<void>,
): Promise<{ reply: AiReply } | { problem: 'provider' | 'storage' }> {
  // The learner can leave the page while the provider is still generating the answer.
  const signal = AbortSignal.timeout(config.responseTimeoutMs)
  let selected = config
  const run = () => explain(selected, input, signal, onDelta)
  let result: Awaited<ReturnType<typeof explain>>
  try {
    result = await run().catch(error => {
      if (!(error instanceof BedrockUnavailable) || signal.aborted || config.provider !== 'ergo' || !config.fallback) throw error
      selected = { ...config, ...config.fallback, fallback: undefined, webSearch: false }
      return run()
    })
  } catch {
    try {
      const saved = await finishRequest(db, thread.userId, id, Date.now(), null, null, reserve, selected.model)
      return { problem: saved ? 'provider' : 'storage' }
    } catch {
      // An expired lease still retains its reservation for this month's budget.
      return { problem: 'storage' }
    }
  }

  const web = config.provider === 'ergo' && config.webSearch
    ? result.web ?? { sources: [], calls: 0, unavailable: true } : undefined
  const reply = { question, answer: result.answer, incomplete: result.incomplete, model: selected.model, web }
  // The reservation covers the more expensive model. Settle only the model that answered.
  const tokenMicros = result.usage ? costMicros(selected, result.usage) :
    selected.provider === 'ergo' ? estimatedCost({ ...selected, fallback: undefined }, input) : reserve
  const micros = tokenMicros + (web?.calls ?? 0) * webSearchMicros
  try {
    const saved = await finishRequest(db, thread.userId, id, Date.now(), reply, result.usage, micros, selected.model)
    return saved ? { reply } : { problem: 'storage' }
  } catch {
    return { problem: 'storage' }
  }
}
