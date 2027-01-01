import assert from 'node:assert/strict'
import test from 'node:test'
import { afternoonPapers } from '../src/corpus/afternoon'
import { sectionsFor } from '../src/corpus/afternoon-fields'
import { readAnswers, sectionAnswers } from '../src/study/afternoon-answers'
import { feedbackInput } from '../src/ai/afternoon'

test('all 36 sections have distinct stable answer slots and question pages inside the case', () => {
  const counts = [[13, 15, 10, 30], [17, 25, 17, 22]]
  let total = 0
  for (const [season, paper] of afternoonPapers.entries()) {
    for (const item of paper.cases) {
      const sections = sectionsFor(paper.id, item.number)
      total += sections.length
      assert.equal(sections.length, item.sections)
      const fields = sections.flatMap(section => section.fields)
      assert.equal(fields.length, counts[season][item.number - 1], paper.id + '/' + item.number)
      assert.equal(new Set(fields.map(field => field.id)).size, fields.length)
      sections.forEach(({ number, fields }, i) => {
        assert.equal(number, i + 1)
        assert.ok(fields.length)
        for (const field of fields) {
          assert.ok(field.id.startsWith('s' + number + '-'))
          assert.ok(field.page >= item.page && field.page < (paper.cases[item.number]?.page ?? 40))
          if (field.options) assert.ok(field.options.length > 1)
        }
      })
    }
  }
  assert.equal(total, 36)
})

function emptyForm(paper: string, number: number) {
  const data: Record<string, unknown> = { format: 'fields-v1' }
  for (const section of sectionsFor(paper, number)) {
    data['answer' + section.number] = ''
    for (const field of section.fields) {
      if (!field.options) data[field.id] = ''
    }
  }
  return data
}

test('the autumn case has two binary choices and three distinct short answers for (4)', () => {
  const sections = sectionsFor('2025-autumn', 1)
  assert.deepEqual(sections[0].fields.map(f => [f.label, f.options]), [
    ['a', ['できる', 'できない']], ['b', ['できる', 'できない']],
  ])
  assert.deepEqual(sections[1].fields.filter(f => f.label.includes('（4）')).map(f => [f.id, f.kind, f.page]), [
    ['s2-4-e', 'short', 7], ['s2-4-f', 'short', 7], ['s2-4-g', 'short', 7],
  ])
  const form = emptyForm('2025-autumn', 1)
  assert.ok('error' in readAnswers(form, sections))
  for (const invalid of [{ 's1-a': '未定' }, { 's1-a': ['できる', 'できない'] },
    { 's2-4-e': ['A', 'B'] }, { 's2-4-e': 'A\nB' }, { 's2-4-e': 'A\0B' },
    { 's3-3': 'い'.repeat(351) }, { 's3-3': undefined }, { 's4-extra': '余分' }]) {
    assert.ok('error' in readAnswers({ ...form, 's2-4-g': 'G', ...invalid }, sections))
  }
  form['s1-b'] = 'できない'
  form['s2-4-e'] = ' E '
  form['s2-4-g'] = 'G'
  form['s3-3'] = '1\r\n2'
  const result = readAnswers(form, sections)
  assert.ok('answers' in result)
  assert.deepEqual(sectionAnswers(result.answers, sections), ['b　できない', '（4）e　E\n（4）g　G', '（3）処理の内容　1\n2', ''])
})

test('multiple-choice retries are independent of posting order and duplicates are rejected', () => {
  const sections = sectionsFor('2025-autumn', 2)
  const read = (values: string[]) => readAnswers({ ...emptyForm('2025-autumn', 2), 's1-symbols': values }, sections)
  assert.deepEqual(read(['ア', 'カ']), read(['カ', 'ア']))
  assert.ok('error' in read(['ア', 'ア']))
  assert.ok('error' in read(['ア', 'キ']))
  assert.deepEqual(read(['カ', 'ア']), { answers: { legacy: ['', '', '', ''], fields: { 's1-symbols': 'ア、カ' } } })
})

test('word limits, unordered groups and previous answers are passed to feedback separately', () => {
  const paper = afternoonPapers[1]
  const item = paper.cases[1]
  const sections = sectionsFor(paper.id, item.number)
  const form = { ...emptyForm(paper.id, item.number), answer2: '設問全体の記録', 's2-f': '💡'.repeat(20), 's2-g': '再評価' }
  assert.ok('error' in readAnswers({ ...form, 's2-f': form['s2-f'] + 'あ' }, sections))
  const result = readAnswers(form, sections)
  assert.ok('answers' in result)
  const input = JSON.parse(feedbackInput(paper, item, result.answers)!)
  assert.equal(input.設問別の答案[1].旧答案, form.answer2)
  assert.deepEqual(input.設問別の答案[1].小問別の答案, [
    { 欄名: 'f', 字数上限: 20, 順不同: 'f・g', 答案: form['s2-f'], 字数: 20 },
    { 欄名: 'g', 字数上限: 20, 順不同: 'f・g', 答案: '再評価', 字数: 3 },
  ])
  assert.match(input.質問, /設問番号と欄名/)
  assert.deepEqual(readAnswers({ ...form, 's2-f': '', 's2-g': '' }, sections), {
    answers: ['', form.answer2, '', '', '', ''],
  })
})
