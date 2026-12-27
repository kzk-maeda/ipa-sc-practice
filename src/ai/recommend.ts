import type { Choice, ExamForm, Item } from '../corpus/catalog'
import type { Database } from '../database'
import { settleQuestion, type Completion } from './ask'
import type { AiBindings, AiConfig, Usage } from './config'
import { reviewMeter } from './meter'
import { buildInput, costMicros } from './responses'
import { studyTools, type Recommendation, type ReviewSelection, type StudyTools } from './review-tools'
import type { Thread } from './store'

export type ReviewInference = (
  input: string, tools: StudyTools, signal: AbortSignal, record: (usage: Usage | null) => Promise<void>,
) => Promise<ReviewSelection>
export type ReviewPlan = Recommendation & { calls: number; micros: number; missing: boolean }
export const reviewPrompt = '履歴から次の復習を選んでください。'
export const reviewLimits = { turns: 3, tools: 4, maxTokens: 1600 }

export function reviewInference(env: AiBindings, config: AiConfig) {
  if (config.provider === 'ergo' && !config.monthlyBudgetMicros) return env.REVIEW_INFERENCE
  return undefined
}

// Illustrative cost, not a spending cap. Tool results change the size of subsequent inputs.
export function reviewEstimate(config: AiConfig) {
  return reviewLimits.turns * costMicros(config, { input: 4000, output: reviewLimits.maxTokens })
}

export async function completeReview(
  db: Database, thread: Thread, id: string, question: string, exam: ExamForm, item: Item,
  choice: Choice, config: AiConfig, infer: ReviewInference,
): Promise<Completion> {
  const signal = AbortSignal.timeout(config.responseTimeoutMs)
  const meter = reviewMeter(db, thread.userId, id, config)
  let snapshot
  try {
    snapshot = await studyTools(db, thread.userId, exam, item, Date.now())
  } catch {
    await settleQuestion(db, thread.userId, id, null, null, 0, config.model)
    return { problem: 'storage' }
  }
  let selection: ReviewSelection | undefined
  if (snapshot.hasCandidates) {
    try {
      // No chat history, booklet transcription, or search capability on this path.
      const input = buildInput(exam, item, choice, [], question)
      selection = await infer(input, snapshot.tools, signal, meter.record)
      signal.throwIfAborted()
    } catch {
      selection = undefined
    }
  }
  const { usage, micros, calls, missing } = meter.snapshot()
  const plan = { ...snapshot.resolve(selection), calls, micros, missing }
  const answer = !snapshot.hasCandidates ? 'この問題以外に今日の復習対象はなく、関連教材も見つかりませんでした。' :
    plan.fallback || !selection ? 'AIの提案を取得できなかったため、学習記録と教材から候補を表示します。' : selection.advice
  const reply = { question, answer, plan, model: config.model }
  return settleQuestion(db, thread.userId, id, reply, usage, micros, config.model)
}
