import type { Database } from '../database'
import type { AiConfig, Usage } from './config'
import { costMicros } from './responses'

// Record cumulative snapshots, never increments. A completed call is billable
// even if the next tool or the final model call fails. No prompts enter this log.
export function reviewMeter(db: Database, userId: string, id: string, config: AiConfig) {
  const steps: ((Usage & { micros: number }) | null)[] = []
  const total = { input: 0, output: 0, cacheReadInput: 0, cacheWriteInput: 0 }
  let micros = 0
  return {
    async record(usage: Usage | null) {
      if (usage && Object.values(usage).some(n => !Number.isSafeInteger(n) || n < 0)) usage = null
      const price = usage ? costMicros(config, usage) : 0
      steps.push(usage ? { ...usage, micros: price } : null)
      if (usage) {
        total.input += usage.input
        total.output += usage.output
        total.cacheReadInput += usage.cacheReadInput ?? 0
        total.cacheWriteInput += usage.cacheWriteInput ?? 0
        micros += price
      }
      const { meta } = await db.prepare(`
        UPDATE ai_requests SET usage_steps = ?, input_tokens = ?, output_tokens = ?, charged_micros = ?
        WHERE user_id = ? AND id = ? AND purpose = 'review' AND state = 'pending' AND lease_until > ?`)
        .bind(JSON.stringify(steps), total.input + total.cacheReadInput + total.cacheWriteInput,
          total.output, micros, userId, id, Date.now()).run()
      if (!meta.changes) throw new Error('Review request expired')
    },
    snapshot() {
      return { usage: steps.some(Boolean) ? { ...total } : null, micros, calls: steps.length, missing: steps.includes(null) }
    },
  }
}
