import type { Choice, ExamForm } from '../corpus/catalog'
import type { Database } from '../database'

type ExamRow = {
  id: string; form_id: string; corpus_version: string; started_at: number; submitted_at: number | null
  sheet: string; revision: number
}

type Answer = { choice: Choice | null; flagged: boolean; elapsed: number }
type Sheet = { position: number; since: number; answers: Answer[] }

export function deadline(exam: ExamForm, startedAt: number) {
  return startedAt + exam.durationMinutes * 60_000
}

export async function beginExam(db: Database, user: string, id: string, exam: ExamForm) {
  const now = Date.now()
  const sheet: Sheet = {
    position: 1, since: now,
    answers: exam.items.map(() => ({ choice: null, flagged: false, elapsed: 0 })),
  }
  await db.prepare(`INSERT INTO mock_exams (id, user_id, form_id, corpus_version, started_at, sheet)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
    .bind(id, user, exam.id, exam.version, now, JSON.stringify(sheet)).run()
  const saved = await readExam(db, user, id)
  return saved?.form_id === exam.id && saved.corpus_version === exam.version
}

export async function examHistory(db: Database, user: string, exam: ExamForm) {
  const { results } = await db.prepare(`SELECT id, started_at, submitted_at FROM mock_exams
    WHERE user_id = ? AND form_id = ? AND corpus_version = ? ORDER BY started_at DESC`)
    .bind(user, exam.id, exam.version).all<Pick<ExamRow, 'id' | 'started_at' | 'submitted_at'>>()
  return results
}

export function readExam(db: Database, user: string, id: string) {
  return db.prepare('SELECT * FROM mock_exams WHERE user_id = ? AND id = ?').bind(user, id).first<ExamRow>()
}

// The server owns the clock. An expired sheet is final even if no browser was open at the deadline.
export function examState(exam: ExamForm, row: ExamRow, now: number) {
  const ends = deadline(exam, row.started_at)
  const finished = row.submitted_at !== null || now >= ends
  const until = Math.min(row.submitted_at ?? now, ends)
  const sheet = JSON.parse(row.sheet) as Sheet
  // Position zero is the confirmation screen. Its time counts against the exam only.
  if (sheet.position) sheet.answers[sheet.position - 1].elapsed += Math.max(0, until - sheet.since)
  sheet.since = until
  return { sheet, finished, ends, elapsed: until - row.started_at }
}

export async function saveExam(db: Database, user: string, row: ExamRow, sheet: Sheet, submit: boolean) {
  const { meta } = await db.prepare(`UPDATE mock_exams SET sheet = ?, submitted_at = ?, revision = revision + 1
    WHERE user_id = ? AND id = ? AND revision = ? AND submitted_at IS NULL`)
    .bind(JSON.stringify(sheet), submit ? sheet.since : null, user, row.id, row.revision).run()
  return meta.changes === 1
}
