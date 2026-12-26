import test from 'node:test'
import assert from 'node:assert/strict'
import { database } from './ai-database'
import { checkWords, lru } from './word-storage'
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
  assert.equal((await nextWord(db, user, now + 60_000))?.term, 'LRU')
  sqlite.exec("UPDATE word_cards SET paused = 1 WHERE term = 'LRU'")
  assert.equal((await nextWord(db, user, now + 60_000))?.term, 'A')
})
