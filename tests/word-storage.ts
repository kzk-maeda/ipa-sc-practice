import assert from 'node:assert/strict'
import type { Database } from '../src/database'
import { wordGenres } from '../src/vocabulary/library'
import {
  changeWordState, concept, gradeWord, knownConcepts, leaseGeneration, nextWord, recordedDue,
  registerWords, releaseGeneration, wordById, wordSources, wordSummary,
} from '../src/vocabulary/store'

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
  assert.deepEqual(await knownConcepts(db, user, [concept(lru)]), new Set([concept(lru)]))
  assert.equal((await knownConcepts(db, 'another', [concept(lru)])).size, 0)
  assert.equal(await changeWordState(db, 'another', id, 1, 'delete'), false)
  assert.equal((await registerWords(db, user, 'registration', [{ ...lru, term: 'FIFO' }], now)).state, 'conflict')
  const [group] = await wordGenres(db, user)
  assert.equal(group.category, 'systems')
  assert.equal(group.total, 1)
  assert.equal(group.words[0].term, 'LRU')
  assert.equal((await wordGenres(db, 'another')).length, 0)
  const grade = { id, event: 'one', revision: 1, rating: 3 as const }
  const attempt = await gradeWord(db, user, grade, now)
  assert.equal(attempt?.next_due, now + 86_400_000)
  assert.equal((await recordedDue(db, user, grade.event))?.next_due, attempt.next_due)
  assert.equal(await recordedDue(db, 'another', grade.event), null)
  assert.equal(await changeWordState(db, user, id, 1, 'pause'), false)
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
  assert.equal(second?.next_due, attempt.next_due + 7 * 86_400_000)
  const race = await Promise.all(['a', 'b'].map(event =>
    gradeWord(db, user, { ...grade, revision: 3, event, rating: 1 }, second.next_due)))
  assert.equal(race.filter(Boolean).length, 1)
  assert.equal((await wordById(db, user, id))?.due_at, second.next_due + 12 * 3_600_000)
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM word_reviews WHERE user_id = ?')
    .bind(user).first<{ n: number }>())?.n, 3)
  assert.equal(await recordedDue(db, user, grade.event), null)

  const { created: [draft] } = await registerWords(db, user, 'draft', [{ ...lru, term: 'LFU', definition: '' }], now)
  assert.equal(await leaseGeneration(db, 'another', draft, 'job', now, 1000), false)
  assert.equal(await leaseGeneration(db, user, draft, 'job', now, 1000), true)
  assert.equal(await leaseGeneration(db, user, draft, 'retry', now, 1000), false)
  await releaseGeneration(db, 'another', 'job')
  assert.equal((await wordById(db, user, draft.id))?.generation_id, 'job')
  await releaseGeneration(db, user, 'job')
  assert.equal((await wordById(db, user, draft.id))?.generation_id, null)
}

export async function checkIntervalMigration(db: Database, migrate: () => Promise<void> | void) {
  const user = 'old-interval'
  const time = now + 123
  const { created: [card, longer] } = await registerWords(db, user, 'initial',
    [lru, { ...lru, term: 'LFU' }], time)
  const input = { id: card.id, revision: 1, event: 'old', rating: 1 as const }
  const before = (await gradeWord(db, user, input, time))!
  const unchanged = await gradeWord(db, user, { ...input, id: longer.id, rating: 4, event: 'long' }, time)
  const minute = time + 60_000
  const memory = JSON.stringify({ ...JSON.parse(before.memory), due: new Date(minute) })
  await db.prepare('UPDATE word_cards SET memory = ?, due_at = ? WHERE user_id = ? AND id = ?')
    .bind(memory, minute, user, card.id).run()
  await db.prepare('UPDATE word_reviews SET memory = ?, next_due = ? WHERE user_id = ? AND event_id = ?')
    .bind(memory, minute, user, input.event).run()
  await migrate()
  const updated = (await wordById(db, user, card.id))!
  const due = time + 12 * 3_600_000
  assert.equal(updated.due_at, due)
  assert.equal(JSON.parse(updated.memory!).due, new Date(due).toISOString())
  assert.equal((await wordById(db, user, longer.id))?.due_at, unchanged?.next_due)
  assert.equal((await wordSummary(db, user, minute)).upcoming, due)
  assert.equal(await nextWord(db, user, due - 1), null)
  const next = { ...input, event: 'again', revision: updated.revision }
  assert.equal(await gradeWord(db, user, next, due - 1), null)
  assert.equal((await nextWord(db, user, due))?.id, card.id)
  assert.ok(await gradeWord(db, user, next, due))
  assert.equal((await gradeWord(db, user, input, due))?.next_due, minute)
}
