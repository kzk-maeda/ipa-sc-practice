import assert from 'node:assert/strict'
import test from 'node:test'
import { studyTools } from '../src/ai/review-tools'
import { choices, getExam, type ExamForm } from '../src/corpus/catalog'
import { createSession, saveAttempt } from '../src/study/store'
import { database } from './ai-database'

const exam = getExam('a2:2025:autumn')!
test('tools use the authenticated subject, expose no solutions and resolve only presented choices', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  async function mistakes(user: string, form: ExamForm, numbers: number[]) {
    const id = crypto.randomUUID()
    await createSession(db, user, id, form)
    for (const n of numbers) {
      const item = form.items[n - 1]
      await saveAttempt(db, user, id, form, item, {
        choice: choices.find(c => c !== item.correct)!, confidence: null, clientAttemptId: crypto.randomUUID(),
      })
    }
    return id
  }
  const session = await mistakes('learner', exam, [4, 11, 17])
  await mistakes('someone-else', exam, [6])
  await mistakes('learner', getExam('a1:2025:spring')!, [6])
  sqlite.prepare("INSERT INTO review_schedule VALUES ('learner',?,17,'ア',1,'2099-01-01',1)").run(session)
  const { tools, resolve } = await studyTools(db, 'learner', exam, exam.items[3], Date.now())
  const pick = { practice: 'Q1', lesson: 'L1', advice: '役割を見直す' }
  assert.equal(resolve(pick).fallback, true)
  const progress = tools.getProgress()
  assert.equal(progress.fields.find(f => f.label === '認証・暗号')?.wrong, 2)
  const candidates = tools.listReviewItems()
  assert.equal(candidates.length, 1)
  assert.match(candidates[0].title, /問11/)
  const lessons = tools.findLessons()
  assert.match(lessons[0].title, /PKI/)
  assert.doesNotMatch(JSON.stringify({ progress, candidates, lessons }), /session|user|learner|correct|choice|https?:|answer/)
  const plan = resolve(pick)
  assert.equal(plan.fallback, false)
  assert.equal(plan.practice?.href, '/review/a2:2025:autumn:11/practice?filter=due')
  assert.equal(plan.lesson?.href, '/contents/crypto-auth/pki')
  assert.equal(resolve({ ...pick, lesson: 'https://example.org' }).fallback, true)
  assert.equal(resolve({ ...pick, practice: 'Q2' }).fallback, true)
})

test('unclassified booklets never get a guessed field or an invented lesson', async t => {
  const { db, sqlite } = database()
  t.after(() => sqlite.close())
  const form = getExam('a2:2020:october')!
  const snapshot = await studyTools(db, 'new', form, form.items[0], Date.now())
  assert.equal(snapshot.hasCandidates, false)
  assert.equal(snapshot.resolve().progress, undefined)
  assert.deepEqual(snapshot.tools.findLessons(), [])
  assert.deepEqual(snapshot.tools.listReviewItems(), [])
})
