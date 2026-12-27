import assert from 'node:assert/strict'
import { aiConfig, BedrockUnavailable, type ErgoInference } from '../src/ai/config'
import { monthlyCosts } from '../src/ai/store'
import { generateDefinitions, generationLease } from '../src/ai/words'
import type { Database } from '../src/database'
import { registerWords, wordById } from '../src/vocabulary/store'
import { lru } from './word-storage'

export const answer = {
  id: 1, fullName: '', definition: '最後に使った順に並べる。', tip: '頻度と区別', category: 'systems', importance: 2, reason: '前提',
}

export async function checkGeneration(db: Database) {
  const user = 'test-generation'
  const id = crypto.randomUUID()
  let calls = 0
  const infer: ErgoInference = async () => {
    calls++
    return { answer: JSON.stringify({ cards: [answer] }), incomplete: false, usage: { input: 1200, output: 300 } }
  }
  const config = aiConfig({ AI_MODE: 'ergo', ERGO_INFERENCE: async () => { throw new BedrockUnavailable() },
    BEDROCK_FALLBACK: { model: 'backup', infer, inputRate: 1, outputRate: 2, maxOutputTokens: 1024,
      cacheReadRate: 1, cacheWriteRate: 1 } })!
  const { created } = await registerWords(db, user, id, [{ ...lru, definition: '' }], Date.now(), generationLease(config))
  await generateDefinitions(db, user, id, created, config)
  assert.equal(calls, 1)
  const updated = (await wordById(db, user, created[0].id))!
  assert.equal(updated.definition, answer.definition)
  assert.equal(updated.importance, 3)
  assert.equal(updated.author, 'ai')
  assert.equal((await monthlyCosts(db, user, Date.now())).total, 1800)
  const row = await db.prepare('SELECT model, purpose, session_id, answer FROM ai_requests WHERE user_id = ?')
    .bind(user).first<{ model: string; purpose: string; session_id: string; answer: string }>()
  assert.equal(row?.model, 'backup')
  assert.equal(row.purpose, 'word')
  assert.equal(row.session_id, 'word:' + id)
  assert.ok(!row.answer.includes(answer.definition))
}
