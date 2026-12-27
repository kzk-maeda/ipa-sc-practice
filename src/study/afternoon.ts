import type { Answers } from './afternoon-answers'
import type { Database } from '../database'

export const assessments = { understood: '理解できた', revisit: '要復習' } as const
export type Assessment = keyof typeof assessments
export type WorkSummary = {
  paper_id: string; case_number: number; assessment: Assessment | null; updated_at: string
}
type Work = WorkSummary & { answers: string; revision: number }

export function afternoonWork(db: Database, user: string, paper: string, number: number) {
  return db.prepare('SELECT answers, assessment, revision FROM afternoon_work WHERE user_id = ? AND paper_id = ? AND case_number = ?')
    .bind(user, paper, number).first<Pick<Work, 'answers' | 'assessment' | 'revision'>>()
}

export async function afternoonHistory(db: Database, user: string) {
  const rows = await db.prepare(`
    SELECT paper_id, case_number, assessment, updated_at FROM afternoon_work
    WHERE user_id = ? ORDER BY updated_at DESC, paper_id, case_number`).bind(user).all<WorkSummary>()
  return rows.results
}

export async function saveDraft(db: Database, user: string, paper: string, number: number, revision: number, answers: Answers) {
  const content = JSON.stringify(answers)
  const now = new Date().toISOString()
  const stmt = revision === 0
    ? db.prepare(`INSERT INTO afternoon_work (user_id, paper_id, case_number, answers, revision, updated_at)
        VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT DO NOTHING`).bind(user, paper, number, content, now)
    : db.prepare(`UPDATE afternoon_work SET answers = ?, assessment = NULL, revision = revision + 1, updated_at = ?
        WHERE user_id = ? AND paper_id = ? AND case_number = ? AND revision = ? AND answers <> ?`)
      .bind(content, now, user, paper, number, revision, content)
  if ((await stmt.run()).meta.changes) return { revision: revision + 1, assessment: null }
  // A retry or an unchanged submission must use the stored revision and keep its assessment.
  const saved = await afternoonWork(db, user, paper, number)
  if (saved?.answers !== content) return false
  return { revision: saved.revision, assessment: saved.assessment }
}

export async function assessWork(db: Database, user: string, paper: string, number: number, revision: number, assessment: Assessment) {
  const result = await db.prepare(`UPDATE afternoon_work SET assessment = ?, revision = revision + 1, updated_at = ?
    WHERE user_id = ? AND paper_id = ? AND case_number = ? AND revision = ?`)
    .bind(assessment, new Date().toISOString(), user, paper, number, revision).run()
  if (result.meta.changes) return true
  const saved = await afternoonWork(db, user, paper, number)
  return saved?.revision === revision + 1 && saved.assessment === assessment
}
