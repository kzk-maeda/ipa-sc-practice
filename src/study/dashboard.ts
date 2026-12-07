import type { Database } from '../database'
import { getExam, type Subject } from '../corpus/catalog'
import { afternoonUrl, findAfternoon } from '../corpus/afternoon'
import { afternoonHistory } from './afternoon'

type MorningRow = {
  id: string; form_id: string; corpus_version: string; touched: string
  answered: number; form_attempts: number; form_correct: number
}

export async function dashboardData(db: Database, user: string) {
  // Only the most recently used session of each edition is offered for resuming.
  // Aggregate scores include all sessions, including repeat practice.
  const [morning, afternoon] = await Promise.all([
    db.prepare(`WITH sessions AS (
      SELECT s.id, s.form_id, s.corpus_version, s.rowid AS sequence, COUNT(a.position) AS answered,
        COALESCE(SUM(a.correct), 0) AS correct, COALESCE(MAX(a.answered_at), s.started_at) AS touched
      FROM study_sessions s LEFT JOIN attempts a ON a.session_id = s.id
      WHERE s.user_id = ? GROUP BY s.id, s.form_id, s.corpus_version, s.started_at, s.rowid
    ), ranked AS (
      SELECT sessions.*, ROW_NUMBER() OVER (PARTITION BY form_id, corpus_version ORDER BY touched DESC, sequence DESC) AS rank,
        SUM(answered) OVER (PARTITION BY form_id, corpus_version) AS form_attempts,
        SUM(correct) OVER (PARTITION BY form_id, corpus_version) AS form_correct FROM sessions
    ) SELECT * FROM ranked WHERE rank = 1 ORDER BY touched DESC, sequence DESC`).bind(user).all<MorningRow>(),
    afternoonHistory(db, user),
  ])
  const totals: Record<Subject, { answered: number; correct: number }> = {
    'A-1': { answered: 0, correct: 0 }, 'A-2': { answered: 0, correct: 0 },
  }
  let resume: { url: string; label: string; touched: string } | undefined
  for (const row of morning.results) {
    const exam = getExam(row.form_id, row.corpus_version)
    if (!exam) continue
    const total = totals[exam.subject]
    total.answered += Number(row.form_attempts)
    total.correct += Number(row.form_correct)
    if (!resume && row.answered < exam.questionCount) {
      resume = { url: `/sessions/${row.id}`, label: `${exam.year}年 ${exam.period} ・ ${exam.subject} ・ 回答済み ${row.answered}/${exam.questionCount}問`, touched: row.touched }
    }
  }
  let drafts = 0, understood = 0, revisit = 0
  for (const work of afternoon) {
    const entry = findAfternoon(work.paper_id, String(work.case_number))
    if (!entry) continue
    if (work.assessment === 'understood') understood++
    else if (work.assessment === 'revisit') revisit++
    else {
      drafts++
      if (!resume || work.updated_at > resume.touched) {
        const { paper, item } = entry
        resume = { url: afternoonUrl(paper, item), label: `${paper.label} 午後 ・ 問${item.number} ${item.title}`, touched: work.updated_at }
      }
    }
  }
  return { totals, resume, drafts, understood, revisit }
}
