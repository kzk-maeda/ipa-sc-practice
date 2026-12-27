import type { Database } from '../database'
import { getExam, type Subject } from '../corpus/catalog'
import { afternoonUrl, findAfternoon } from '../corpus/afternoon'
import { afternoonHistory } from './afternoon'
import { latestSessions } from './store'

export async function dashboardData(db: Database, user: string) {
  // Aggregate scores include all sessions, including repeat practice.
  const [morning, afternoon] = await Promise.all([
    latestSessions(db, user),
    afternoonHistory(db, user),
  ])
  const totals: Record<Subject, { answered: number; correct: number }> = {
    'A-1': { answered: 0, correct: 0 }, 'A-2': { answered: 0, correct: 0 },
  }
  let resume: { url: string; label: string; touched: string } | undefined
  for (const row of morning) {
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
        resume = { url: afternoonUrl(paper, item), label: `${paper.label} ${paper.part} ・ 問${item.number} ${item.title}`, touched: work.updated_at }
      }
    }
  }
  return { totals, resume, drafts, understood, revisit }
}
