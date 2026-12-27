import test from 'node:test'
import { readFileSync } from 'node:fs'
import { grades, intervalLabel, nextMemory } from '../src/vocabulary/schedule'
import assert from 'node:assert/strict'
import { database } from './ai-database'
import { checkIntervalMigration, checkWords, lru } from './word-storage'
import { gradeWord, nextWord, registerWords, wordSummary } from '../src/vocabulary/store'

test('FSRS deadlines, owner scope, duplicate sources, races and idempotency', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  await checkWords(db)
})

test('only ready cards are queued, overdue before new, then importance', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const now = Date.now()
  const user = 'test'
  await registerWords(db, user, 'batch', [
    { ...lru, term: 'A', importance: 1 }, { ...lru, term: 'B', definition: '' }, lru,
  ], now)
  assert.equal((await wordSummary(db, user, now)).fresh, 2)
  const card = (await nextWord(db, user, now))!
  assert.equal(card.term, 'LRU')
  await gradeWord(db, user, { id: card.id, rating: 1, revision: 1, event: 'e' }, now)
  assert.equal((await nextWord(db, user, now))?.term, 'A')
  assert.equal((await nextWord(db, user, now + 12 * 3_600_000))?.term, 'LRU')
  sqlite.exec("UPDATE word_cards SET paused = 1 WHERE term = 'LRU'")
  assert.equal((await nextWord(db, user, now + 12 * 3_600_000))?.term, 'A')
})

test('existing minute deadlines are moved to 12 hours after the last review', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  await checkIntervalMigration(db, () => sqlite.exec(readFileSync('migrations/0011_word_interval.sql', 'utf8')))
})

test('all ratings and states respect the minimum and keep the serialized due consistent', () => {
  let now = Date.parse('2026-12-31T23:30:00+09:00')
  let memory: string | null = null
  assert.equal(intervalLabel(null, now, 1), '12時間後')
  assert.equal(intervalLabel(null, now, 3), '1日後')
  for (const choice of [1, 2, 3, 4, 1, 3, 2, 1] as const) {
    for (const rating of grades) {
      const result = nextMemory(memory, now, rating)
      assert.ok(result.due >= now + 12 * 3_600_000)
      assert.equal(new Date(result.due).toISOString(), JSON.parse(result.memory).due)
    }
    const next = nextMemory(memory, now, choice)
    memory = next.memory
    now = next.due
  }
})
