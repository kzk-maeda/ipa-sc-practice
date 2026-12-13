import { exams, type Subject } from '../corpus/catalog'
import type { Database } from '../database'

const day = 86_400_000
const jst = 9 * 3_600_000
const questions = new Map(exams.flatMap(exam => exam.items.map(item => [item.group, exam.subject] as const)))

type Score = { answered: number; correct: number }
type Group = Score & { item_group: string; first_correct: number | null; recent_at: string | null }

function total(days: Score[]) {
  return days.reduce((sum, entry) => ({
    answered: sum.answered + entry.answered, correct: sum.correct + entry.correct,
  }), { answered: 0, correct: 0 })
}

export async function learningStats(db: Database, user: string, now = Date.now()) {
  const start = Math.floor((now + jst) / day) * day - jst - 29 * day
  const days = Array.from({ length: 30 }, (_, i) => ({
    date: new Date(start + i * day + jst).toISOString().slice(0, 10), answered: 0, correct: 0,
  }))
  // Rank the learner's entire history before grouping old attempts together.
  // This keeps retries inside the calendar from becoming first attempts.
  const { results } = await db.prepare(`
    WITH ranked AS (
      SELECT a.item_group, a.correct, CASE WHEN a.answered_at >= ? THEN a.answered_at END AS recent_at,
        ROW_NUMBER() OVER (PARTITION BY a.item_group ORDER BY a.answered_at, a.rowid) AS answer_rank
      FROM attempts a JOIN study_sessions s ON s.id = a.session_id
      WHERE s.user_id = ? AND a.answered_at <= ?
    )
    SELECT item_group, recent_at, COUNT(*) AS answered, SUM(correct) AS correct,
      MAX(CASE WHEN answer_rank = 1 THEN correct END) AS first_correct
    FROM ranked GROUP BY item_group, recent_at`)
    .bind(new Date(start).toISOString(), user, new Date(now).toISOString()).all<Group>()

  const first = { answered: 0, correct: 0 }
  const repeats = { answered: 0, correct: 0 }
  const remaining: Record<Subject, number> = { 'A-1': 0, 'A-2': 0 }
  for (const subject of questions.values()) remaining[subject]++
  for (const row of results) {
    const subject = questions.get(row.item_group)
    if (!subject) continue
    if (row.first_correct !== null) {
      first.answered++
      first.correct += row.first_correct
      remaining[subject]--
    }
    repeats.answered += row.answered - Number(row.first_correct !== null)
    repeats.correct += row.correct - (row.first_correct ?? 0)
    if (row.recent_at) {
      const entry = days[Math.floor((Date.parse(row.recent_at) - start) / day)]
      entry.answered += row.answered
      entry.correct += row.correct
    }
  }
  return { days, week: total(days.slice(-7)), month: total(days), first, repeats, remaining }
}

// Namespace local preferences per learner without putting the database user ID in the page.
export async function examDateKey(user: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('exam-date:' + user))
  return 'ipa:exam-date:' + Array.from(new Uint8Array(digest, 0, 16), byte => byte.toString(16).padStart(2, '0')).join('')
}

export type LearningStats = Awaited<ReturnType<typeof learningStats>>
