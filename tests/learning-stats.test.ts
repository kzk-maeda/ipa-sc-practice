import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import type { Database } from '../src/database'
import { examDateKey, learningStats } from '../src/study/learning-stats'

test('morning statistics respect JST day boundaries, the first ever answer, and learner scope', async t => {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec(readFileSync(new URL('../migrations/0001_study.sql', import.meta.url), 'utf8'))
  const db = {
    prepare: (query: string) => ({
      bind: (...args: string[]) => ({ all: async () => ({ results: sql.prepare(query).all(...args) }) }),
    }),
  } as Database
  const answer = (who: string, form: string, no: number, correct: number, when: string) => {
    const id = crypto.randomUUID()
    const key = form + ':' + no
    sql.prepare('INSERT INTO study_sessions VALUES (?, ?, ?, ?, ?)').run(id, who, form, 'v1', when)
    sql.prepare('INSERT INTO attempts VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)')
      .run(id, no, key, key, 'unclassified', 'ア', correct, id, when)
  }
  const now = Date.parse('2028-02-29T15:01:00.000Z') // Mar 1 in Japan
  const spring = 'a1:2025:spring'
  const autumn = 'a2:2025:autumn'
  answer('other', spring, 3, 0, '2028-02-29T15:00:00.000Z')
  const empty = await learningStats(db, 'student', now)
  assert.deepEqual(empty.remaining, { 'A-1': 990, 'A-2': 425 })
  assert.equal(empty.month.answered, 0)
  answer('student', spring, 1, 0, '2028-01-31T14:59:59.999Z')
  answer('student', spring, 1, 1, '2028-01-31T15:00:00.000Z')
  answer('student', spring, 2, 1, '2028-02-23T14:59:59.999Z')
  answer('student', autumn, 1, 0, '2028-02-23T15:00:00.000Z')
  answer('student', autumn, 1, 1, '2028-02-29T14:59:59.999Z')
  answer('student', spring, 2, 1, '2028-02-29T15:00:00.000Z')
  const stats = await learningStats(db, 'student', now)
  assert.equal(stats.days.length, 30)
  assert.deepEqual(stats.days[0], { date: '2028-02-01', answered: 1, correct: 1 })
  assert.deepEqual(stats.days.at(-1), { date: '2028-03-01', answered: 1, correct: 1 })
  assert.deepEqual(stats.week, { answered: 3, correct: 2 })
  assert.deepEqual(stats.month, { answered: 5, correct: 4 })
  assert.deepEqual(stats.first, { answered: 3, correct: 1 })
  assert.deepEqual(stats.repeats, { answered: 3, correct: 3 })
  assert.deepEqual(stats.remaining, { 'A-1': 988, 'A-2': 424 })
})

test('exam date preferences are scoped to each learner on a shared browser', async () => {
  const key = await examDateKey('learner-one')
  assert.equal(key, await examDateKey('learner-one'))
  assert.notEqual(key, await examDateKey('learner-two'))
  assert.doesNotMatch(key, /learner-one/)
})
