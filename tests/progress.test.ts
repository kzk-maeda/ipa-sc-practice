import assert from 'node:assert/strict'
import test from 'node:test'
import { exams } from '../src/corpus/catalog'
import { requiredSamples, summarize } from '../src/study/progress'
import type { Attempt } from '../src/study/store'
import { ProgressPage } from '../src/views/pages'

test('a single question cannot determine a weakness and larger catalogs restore the normal threshold', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 40].map(requiredSamples), [null, null, 2, 3, 3, 3])
})

test('service management gives a provisional result only after both distinct questions are answered', () => {
  const answers: Attempt[] = []
  for (const exam of exams) {
    if (exam.subject !== 'A-1') continue
    for (const item of exam.items) {
      if (item.format !== 'text' || item.category !== 'service') continue
      answers.push({
        session_id: exam.id, position: item.number, item_id: item.id, item_group: item.group,
        category: item.category, choice: item.correct, correct: 1, confidence: 'sure',
        client_attempt_id: item.id, answered_at: '2026-12-10T00:00:00.000Z',
      })
    }
  }
  const service = (records: Attempt[]) => summarize(records, new Set(), 'A-1').find(c => c.key === 'service')!
  const repeated = service([answers[0], { ...answers[0], session_id: 'retry', correct: 0 }])
  assert.equal(repeated.sampleSize, 1)
  assert.equal(repeated.status, 'データ不足')
  assert.equal(repeated.provisional, false)

  const complete = service(answers)
  assert.equal(complete.available, 2)
  assert.equal(complete.status, '安定')
  assert.equal(complete.provisional, true)
  const evidence: Attempt[] = [{ ...answers[0], correct: 0 }, answers[1]]
  assert.equal(service(evidence).status, '要対策')
  const html = ProgressPage({
    data: { evidence, history: evidence, marks: new Set(), stats: { answered: 2, correct: 1 } },
    subject: 'A-1', filter: 'service', usage: null,
  }).toString()
  assert.match(html, /料金を取得できませんでした/)
  assert.match(html, /対象は全2問/)
  assert.match(html, /要対策（参考）/)
  assert.match(html, /平均が0\.4点以上/)
})
