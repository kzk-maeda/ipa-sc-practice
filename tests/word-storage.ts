import assert from 'node:assert/strict'
import type { Database } from '../src/database'
import { gradeWord, nextWord, registerWords, wordById, wordSources, wordSummary } from '../src/vocabulary/store'

const now = Date.parse('2026-12-26T09:00:00+09:00')
export const lru = {
  term: 'LRU', sense: '', definition: '最後に使った時刻で判断', category: 'systems',
  full_name: '', tip: '', importance: 3, reason: '設問の主題',
  source: { item_id: 'a1:2025:spring:6', session_id: 'session', location: '設問', corpus_version: 'v1' },
}

export async function checkWords(db: Database) {
  const user = 'word-learner'
  const submit = () => registerWords(db, user, 'registration', [lru], now)
  const results = await Promise.all([submit(), submit()])
  assert.deepEqual(results.map(r => r.state).sort(), ['created', 'replay'])
  const { id } = results[0].created[0]
  assert.equal(await wordById(db, 'another', id), null)
  assert.equal((await registerWords(db, user, 'registration', [{ ...lru, term: 'FIFO' }], now)).state, 'conflict')
  const grade = { id, event: 'one', revision: 1, rating: 3 as const }
  const attempt = await gradeWord(db, user, grade, now)
  assert.equal(attempt?.next_due, now + 600_000)
  assert.equal((await gradeWord(db, user, grade, now + 1))?.next_due, attempt.next_due)
  assert.equal(await gradeWord(db, user, { ...grade, rating: 4 }, now), null)
  assert.equal(await gradeWord(db, 'other', grade, now), null)
  assert.equal(await gradeWord(db, user, { ...grade, revision: 2, event: 'early' }, now + 1), null)
  await registerWords(db, user, 'another', [
    { ...lru, term: ' ｌｒｕ ', source: { ...lru.source, item_id: 'a1:2025:autumn:6' } },
  ], now + 1)
  assert.equal((await wordSources(db, user, id)).length, 2)
  assert.equal((await wordById(db, user, id))?.revision, 2)
  assert.deepEqual({ ...await wordSummary(db, user, now + 1) }, { total: 1, fresh: 0, due: 0, upcoming: attempt.next_due, drafts: 0 })
  assert.equal(await nextWord(db, user, now + 1), null)
  const second = await gradeWord(db, user, { ...grade, revision: 2, event: 'two' }, attempt.next_due)
  assert.equal(second?.next_due, attempt.next_due + 2 * 86400_000)
  const race = await Promise.all(['a', 'b'].map(event =>
    gradeWord(db, user, { ...grade, revision: 3, event, rating: 1 }, second.next_due)))
  assert.equal(race.filter(Boolean).length, 1)
  assert.equal((await wordById(db, user, id))?.due_at, second.next_due + 600_000)
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM word_reviews WHERE user_id = ?')
    .bind(user).first<{ n: number }>())?.n, 3)
}
