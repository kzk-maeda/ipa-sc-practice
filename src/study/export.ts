import { findAfternoon } from '../corpus/afternoon'
import { sectionsFor } from '../corpus/afternoon-fields'
import { sectionAnswers, type Answers } from './afternoon-answers'
import { categories, getExam } from '../corpus/catalog'
import type { Database } from '../database'
import { assessments, type WorkSummary } from './afternoon'
import { unclassified, type Attempt } from './store'

type Answer = Pick<Attempt, 'position' | 'item_group' | 'category' | 'choice' | 'confidence' | 'correct' | 'answered_at'> &
  { form_id: string; started_at: string }

export async function exportRecords(db: Database, user: string) {
  // Select only study fields. Session and account identifiers stay in the database.
  const [answers, marks, work] = await db.batch([
    db.prepare(`
      SELECT s.form_id, s.started_at, a.position, a.item_group, a.category, a.choice, a.confidence, a.correct, a.answered_at
      FROM attempts a JOIN study_sessions s ON s.id = a.session_id
      WHERE s.user_id = ? ORDER BY a.answered_at, a.rowid`).bind(user),
    db.prepare('SELECT item_group FROM review_marks WHERE user_id = ? ORDER BY item_group').bind(user),
    db.prepare(`
      SELECT paper_id, case_number, answers, assessment, updated_at
      FROM afternoon_work WHERE user_id = ? ORDER BY updated_at, paper_id, case_number`).bind(user),
  ])
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    attempts: answers.results as Answer[],
    reviewMarks: marks.results.map(mark => mark.item_group as string),
    afternoon: (work.results as (WorkSummary & { answers: string })[]).map(row => ({
      ...row, answers: sectionAnswers(JSON.parse(row.answers) as Answers, sectionsFor(row.paper_id, row.case_number)),
    })),
  }
}

export function csvRow(...values: (string | number)[]) {
  return values.map(value => {
    // Quoting alone does not stop spreadsheet apps evaluating an answer as a formula.
    const text = String(value)
    const prefix = /^[\s\p{Cf}]*[=+@＝＋－＠-]|^[\t\r\n]/u.test(text) ? "'" : ''
    return '"' + prefix + text.replaceAll('"', '""') + '"'
  }).join(',')
}

function jst(iso: string) {
  return new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ')
}

export function exportCsv(records: Awaited<ReturnType<typeof exportRecords>>) {
  const marks = new Set(records.reviewMarks)
  const rows = [csvRow('科目', '年度・期', '問', '設問', 'カテゴリ', '回答', '判定', '自信度', '現在の要復習', '自己評価',
    '演習開始日時（日本時間）', '回答・更新日時（日本時間）')]
  for (const record of records.attempts) {
    const exam = getExam(record.form_id)
    const category = record.category === unclassified ? '' : categories[record.category]?.label ?? record.category
    const confidence = record.confidence === 'sure' ? '自信あり' : record.confidence === 'unsure' ? '自信なし' : ''
    rows.push(csvRow(exam?.subject ?? '', exam ? `${exam.year}年 ${exam.period}` : record.form_id, record.position, '',
      category, record.choice, record.correct ? '正解' : '不正解', confidence, marks.has(record.item_group) ? '要復習' : '', '',
      jst(record.started_at), jst(record.answered_at)))
  }
  for (const record of records.afternoon) {
    const entry = findAfternoon(record.paper_id, String(record.case_number))
    const assessment = record.assessment ? assessments[record.assessment] : ''
    const label = entry && entry.paper.part !== '午後' ? entry.paper.label + ' ' + entry.paper.part : entry?.paper.label
    record.answers.forEach((answer, index) => {
      rows.push(csvRow('B', label ?? record.paper_id, record.case_number, index + 1, '', answer,
        '', '', '', assessment, '', jst(record.updated_at)))
    })
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}
