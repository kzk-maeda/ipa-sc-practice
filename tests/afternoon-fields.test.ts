import assert from 'node:assert/strict'
import test from 'node:test'
import { afternoonCount, afternoonDocument, afternoonPapers, afternoonUrl, findAfternoon } from '../src/corpus/afternoon'
import { archive, sectionsFor } from '../src/corpus/afternoon-fields'
import { readAnswers, sectionAnswers } from '../src/study/afternoon-answers'
import { feedbackInput } from '../src/ai/afternoon'

test('all afternoon sections have distinct stable answer slots and question pages inside the case', () => {
  const counts: Record<string, number[]> = {
    '2025-autumn': [13, 15, 10, 30], '2025-spring': [17, 25, 17, 22],
    '2024-autumn': [11, 12, 11, 12], '2024-spring': [13, 11, 13, 11],
    '2023-autumn': [7, 15, 12, 13],
    '2023-spring-pm1': [11, 10, 21], '2023-spring-pm2': [18, 24],
    '2022-autumn-pm1': [10, 12, 10], '2022-autumn-pm2': [24, 20],
    '2022-spring-pm1': [8, 12, 11], '2022-spring-pm2': [20, 27],
    '2021-autumn-pm1': [11, 10, 14], '2021-autumn-pm2': [18, 16],
    '2021-spring-pm1': [15, 19, 8], '2021-spring-pm2': [16, 17],
    '2020-october-pm1': [11, 9, 11], '2020-october-pm2': [23, 16],
    '2019-autumn-pm1': [17, 16, 10], '2019-autumn-pm2': [29, 33],
    '2019-spring-pm1': [11, 10, 11], '2019-spring-pm2': [18, 18],
    '2018-autumn-pm1': [13, 13, 9], '2018-autumn-pm2': [34, 33],
    '2018-spring-pm1': [10, 9, 15], '2018-spring-pm2': [13, 16],
    '2017-autumn-pm1': [16, 11, 15], '2017-autumn-pm2': [22, 17],
    '2017-spring-pm1': [12, 11, 15], '2017-spring-pm2': [17, 15],
  }
  assert.deepEqual(afternoonPapers.map(p => p.id), Object.keys(counts))
  assert.deepEqual(Object.keys(archive).sort(), Object.keys(counts).sort())
  assert.equal(afternoonCount, 80)
  let total = 0
  for (const paper of afternoonPapers) {
    assert.equal(paper.cases.length, counts[paper.id].length)
    for (const doc of [paper.questions, paper.answers, paper.commentary]) {
      assert.equal(new URL(doc.url).origin, 'https://www.ipa.go.jp')
      assert.match(doc.sha256, /^[0-9a-f]{64}$/)
      assert.equal(afternoonDocument('b:' + paper.id, doc.sha256), doc)
    }
    for (const item of paper.cases) {
      const sections = sectionsFor(paper.id, item.number)
      const [, , id, number] = afternoonUrl(paper, item).split('/')
      assert.deepEqual(findAfternoon(id, number), { paper, item })
      assert.ok(item.page >= 2 && item.page <= paper.questions.pages)
      assert.ok(item.answerPage >= 1 && item.answerPage <= paper.answers.pages)
      assert.ok(item.commentaryPage >= 1 && item.commentaryPage <= paper.commentary.pages)
      total += sections.length
      assert.equal(sections.length, item.sections)
      const fields = sections.flatMap(section => section.fields)
      assert.equal(fields.length, counts[paper.id][item.number - 1], paper.id + '/' + item.number)
      assert.equal(new Set(fields.map(field => field.id)).size, fields.length)
      sections.forEach(({ number, fields }, i) => {
        assert.equal(number, i + 1)
        assert.ok(fields.length)
        assert.equal(new Set(fields.map(f => f.label)).size, fields.length)
        for (const field of fields) {
          assert.ok(field.id.startsWith('s' + number + '-'))
          assert.ok(field.page >= item.page && field.page < (paper.cases[item.number]?.page ?? paper.questions.pages + 1))
          if (field.options) {
            assert.ok(field.options.length > 1)
            assert.equal(new Set(field.options).size, field.options.length)
            assert.ok(field.options.every(value => value && !value.includes('、')))
          }
        }
      })
    }
  }
  assert.equal(total, 321)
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

test('the full set of fields on each paper can be saved, exported and mapped to feedback', () => {
  for (const paper of afternoonPapers) for (const item of paper.cases) {
    const sections = sectionsFor(paper.id, item.number)
    const fields = sections.flatMap(s => s.fields)
    const form = emptyForm(paper.id, item.number)
    for (const field of fields) {
      form[field.id] = field.options?.at(-1) ?? '字'.repeat(field.limit ?? 1)
    }
    const result = readAnswers(form, sections)
    assert.ok('answers' in result, paper.id + '/' + item.number)
    const lines = sectionAnswers(result.answers, sections)
    const feedback = JSON.parse(feedbackInput(paper, item, result.answers)!)
    for (const [i, section] of sections.entries()) {
      const entry = feedback.設問別の答案[i]
      assert.ok(entry.問題の条件とIPA解答例と採点講評の要約.trim())
      assert.equal(entry.小問別の答案.length, section.fields.length)
      for (const [j, field] of section.fields.entries()) {
        assert.ok(lines[i].includes(field.label + '　' + form[field.id]))
        assert.equal(entry.小問別の答案[j].答案, form[field.id])
      }
    }
  }
})
