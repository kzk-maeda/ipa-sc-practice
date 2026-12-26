import type { ReviewPlan } from './recommend'
import type { Database } from '../database'
import type { WebEvidence } from './web'
import { historyLimit, type AiConfig, type Usage } from './config'

export const contentLifetime = 30 * 86_400_000
const usageLifetime = 90 * 86_400_000

export type Purpose = 'explanation' | 'feedback' | 'review' | 'word'
export type Thread = { userId: string; sessionId: string; position: number }
export type AiTurn = { question: string; answer: string; web?: WebEvidence; plan?: ReviewPlan }
export type ChatTurn = { id: string; question: string; model: string; purpose: Purpose } & (
  | { state: 'complete'; answer: string; web?: WebEvidence; plan?: ReviewPlan }
  | { state: 'pending' | 'failed'; answer: null }
)
type Reservation = Thread & {
  id: string
  purpose?: Purpose
  hash: string
  question: string
  now: number
  reserve: number
  promptVersion: number
}

function periods(now: number) {
  const day = new Date(now + 9 * 3_600_000).toISOString().slice(0, 10)
  return { day, month: day.slice(0, 7) }
}

type UsageGroup = { purpose: Purpose; model: string; requests: number; micros: number; incomplete: number }

export async function monthlyUsage(db: Database, userId: string, now: number) {
  const { day, month } = periods(now)
  // Include recorded steps from interrupted reviews, never ordinary failed reservations.
  const { results: groups } = await db.prepare(`
    SELECT purpose, model, COUNT(*) AS requests, CAST(COALESCE(SUM(charged_micros), 0) AS BIGINT) AS micros,
      SUM(CASE WHEN purpose = 'review' AND usage_steps LIKE '%null%' THEN 1 ELSE 0 END) AS incomplete
    FROM ai_requests WHERE user_id = ? AND month = ? AND (state = 'complete' OR (purpose = 'review' AND usage_steps IS NOT NULL))
    GROUP BY purpose, model ORDER BY micros DESC, purpose, model`)
    .bind(userId, month).all<UsageGroup>()
  const total = groups.reduce((sum, row) => sum + row.micros, 0)
  const [year, monthNumber, elapsedDays] = day.split('-').map(Number)
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return { month, total, forecast: Math.round(total * days / elapsedDays), groups }
}

export async function monthlyCosts(db: Database, userId: string, now: number) {
  const { total, forecast } = await monthlyUsage(db, userId, now)
  return { total, forecast }
}

export async function hashQuestion(thread: Thread, question: string, bookletText = '', purpose: Purpose = 'explanation') {
  const parts: unknown[] = [thread.sessionId, thread.position, question]
  if (bookletText) parts.push(bookletText)
  // Keep legacy hashes unchanged for existing clients.
  if (purpose === 'review' || purpose === 'word') parts.push({ purpose })
  const payload = new TextEncoder().encode(JSON.stringify(parts))
  const digest = await crypto.subtle.digest('SHA-256', payload)
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

function readJson<T>(value: string | null): T | undefined {
  return value ? JSON.parse(value) : undefined
}

export async function previousRequest(db: Database, userId: string, id: string, now: number) {
  const row = await db.prepare(`
    SELECT session_id, position, model, purpose, payload_hash, state, lease_until,
      CASE WHEN COALESCE(finished_at, started_at) > ? THEN question END AS question,
      CASE WHEN finished_at > ? THEN answer END AS answer,
      CASE WHEN finished_at > ? THEN web_evidence END AS web_evidence,
      CASE WHEN finished_at > ? THEN review_plan END AS review_plan
    FROM ai_requests WHERE user_id = ? AND id = ?`)
    .bind(now - contentLifetime, now - contentLifetime, now - contentLifetime, now - contentLifetime, userId, id)
    .first<{ session_id: string; position: number; model: string; purpose: Purpose; payload_hash: string; state: ChatTurn['state']; lease_until: number; question: string | null; answer: string | null; web_evidence: string | null; review_plan: string | null }>()
  if (!row) return null
  const { web_evidence, review_plan, ...request } = row
  return { ...request, web: readJson<WebEvidence>(web_evidence), plan: readJson<ReviewPlan>(review_plan) }
}

export async function recentTurns(db: Database, thread: Thread, now: number) {
  const { results } = await db.prepare(`
    SELECT id, model, purpose, question, answer, web_evidence, review_plan,
      CASE WHEN state = 'pending' AND lease_until <= ? THEN 'failed' ELSE state END AS state
    FROM ai_requests
    WHERE user_id = ? AND session_id = ? AND position = ? AND COALESCE(finished_at, started_at) > ? AND question IS NOT NULL
    ORDER BY started_at DESC, rowid DESC LIMIT ?`)
    .bind(now, thread.userId, thread.sessionId, thread.position, now - contentLifetime, historyLimit).all<ChatTurn & { web_evidence: string | null; review_plan: string | null }>()
  return results.reverse().map(({ web_evidence, review_plan, ...turn }) => {
    if (turn.state === 'complete') {
      turn.web = readJson<WebEvidence>(web_evidence)
      turn.plan = readJson<ReviewPlan>(review_plan)
    }
    return turn
  })
}

// Visible turns can include personal recommendations. Neither their prompts nor
// their answers belong in model context, including a subsequent web search.
export async function explanationHistory(db: Database, thread: Thread, now: number) {
  const { results } = await db.prepare(`
    SELECT question, answer FROM ai_requests
    WHERE user_id = ? AND session_id = ? AND position = ? AND purpose = 'explanation'
      AND state = 'complete' AND finished_at > ? AND question IS NOT NULL AND answer IS NOT NULL
    ORDER BY started_at DESC, rowid DESC LIMIT ?`)
    .bind(thread.userId, thread.sessionId, thread.position, now - contentLifetime, historyLimit).all<AiTurn>()
  return results.reverse()
}

export async function reserveRequest(db: Database, request: Reservation, config: AiConfig) {
  const { userId, sessionId, position, id, hash, now, reserve, promptVersion } = request
  const { day, month } = periods(now)
  // Only explicitly configured limits need a quota query. The unique request ID
  // always prevents duplicate inference, even across simultaneous submissions.
  const checks: string[] = []
  const params: (number | string)[] = []
  if (config.dailyLimit) {
    checks.push('(SELECT COUNT(*) FROM ai_requests WHERE user_id = ? AND day = ?) < ?')
    params.push(userId, day, config.dailyLimit)
  }
  if (config.monthlyBudgetMicros) {
    checks.push('(SELECT COALESCE(SUM(COALESCE(charged_micros, reserved_micros)), 0) FROM ai_requests WHERE month = ?) + ? <= ?')
    params.push(month, reserve, config.monthlyBudgetMicros)
  }
  const { meta } = await db.prepare(`
    INSERT INTO ai_requests (
      user_id, id, session_id, position, payload_hash, model, prompt_version, state,
      started_at, lease_until, day, month, reserved_micros, question, purpose
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?
    WHERE ${checks.join(' AND ') || 'TRUE'}
    ON CONFLICT(user_id, id) DO NOTHING`)
    .bind(userId, id, sessionId, position, hash, config.model, promptVersion, now, now + config.responseTimeoutMs + 45_000, day, month, reserve,
      request.question, request.purpose ?? 'explanation', ...params).run()
  return meta.changes === 1
}

export async function finishRequest(
  db: Database, userId: string, id: string, now: number, result: AiTurn | null, usage: Usage | null, micros: number, model?: string,
) {
  const inputTokens = usage ? usage.input + (usage.cacheReadInput ?? 0) + (usage.cacheWriteInput ?? 0) : null
  const { meta } = await db.prepare(`
    UPDATE ai_requests SET state = ?, finished_at = ?, answer = ?, web_evidence = ?, review_plan = ?,
      input_tokens = ?, output_tokens = ?, charged_micros = ?, model = COALESCE(?, model)
    WHERE user_id = ? AND id = ? AND state = 'pending' AND lease_until > ?`)
    .bind(result ? 'complete' : 'failed', now, result?.answer ?? null, result?.web ? JSON.stringify(result.web) : null,
      result?.plan ? JSON.stringify(result.plan) : null, inputTokens, usage?.output ?? null, micros, model ?? null, userId, id, now).run()
  return meta.changes === 1
}

export async function clearThread(db: Database, thread: Thread, now: number) {
  const { userId, sessionId, position } = thread
  const selector = 'user_id = ? AND session_id = ? AND position = ?'
  const [active] = await db.batch([
    db.prepare(`SELECT 1 FROM ai_requests WHERE ${selector} AND state = 'pending' AND lease_until > ? LIMIT 1`)
      .bind(userId, sessionId, position, now),
    db.prepare(`UPDATE ai_requests SET question = NULL, answer = NULL, web_evidence = NULL, review_plan = NULL
      WHERE ${selector} AND question IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM ai_requests WHERE ${selector} AND state = 'pending' AND lease_until > ?)`)
      .bind(userId, sessionId, position, userId, sessionId, position, now),
  ])
  return active.results.length === 0
}

export async function pruneAi(db: Database, now: number) {
  await db.batch([
    db.prepare('DELETE FROM ai_requests WHERE started_at <= ?').bind(now - usageLifetime),
    db.prepare('UPDATE ai_requests SET question = NULL, answer = NULL, web_evidence = NULL, review_plan = NULL WHERE COALESCE(finished_at, started_at) <= ? AND question IS NOT NULL')
      .bind(now - contentLifetime),
  ])
}
