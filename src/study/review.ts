import { subjects, type Choice, type Subject } from '../corpus/catalog'
import type { Database } from '../database'
import type { Attempt } from './store'

export type ReviewItem = Attempt & {
  marked: number
  streak: number
  next_day: string | null
  revision: number
  review_choice: Choice | null
}

export const intervals = [1, 3, 7, 14] as const
export const filters = { due: '今日の復習', marked: '要復習', wrong: '間違い', unsure: '自信なし' }
export type ReviewFilter = keyof typeof filters

export function reviewDay(now = Date.now()) {
  return new Date(now + 9 * 3_600_000).toISOString().slice(0, 10)
}

export function due(item: ReviewItem, today: string) {
  return item.revision === 0 || (item.next_day !== null && item.next_day <= today)
}

export function matches(item: ReviewItem, filter: ReviewFilter, today: string) {
  switch (filter) {
    case 'due': return due(item, today)
    case 'marked': return Boolean(item.marked)
    case 'wrong': return !item.correct
    case 'unsure': return item.confidence === 'unsure'
  }
}

// A new regular attempt starts a fresh schedule. Review answers never affect
// the original session's progress, answer history or grades.
export async function reviewItems(db: Database, user: string, subject: Subject) {
  const { results } = await db.prepare(`
    WITH ranked AS (
      SELECT a.*, ROW_NUMBER() OVER (
        PARTITION BY a.item_group ORDER BY a.answered_at DESC, a.rowid DESC
      ) AS rank
      FROM attempts a JOIN study_sessions s ON s.id = a.session_id
      WHERE s.user_id = ? AND s.form_id LIKE ?
    )
    SELECT a.*, CASE WHEN m.item_group IS NULL THEN 0 ELSE 1 END AS marked,
      COALESCE(r.streak, 0) AS streak, r.next_day, COALESCE(r.revision, 0) AS revision, r.choice AS review_choice
    FROM ranked a
    LEFT JOIN review_marks m ON m.user_id = ? AND m.item_group = a.item_group
    LEFT JOIN review_schedule r ON r.user_id = ? AND r.session_id = a.session_id AND r.position = a.position
    WHERE a.rank = 1 AND (m.item_group IS NOT NULL OR a.correct = 0 OR a.confidence = 'unsure')
    ORDER BY a.answered_at DESC, a.item_group`)
    .bind(user, `${subjects[subject].slug}:%`, user, user).all<ReviewItem>()
  return results
}

export function schedule(item: ReviewItem, choice: Choice, correct: Choice, today: string) {
  // Repeating a correct response before it is due cannot skip intervals.
  if (choice === correct && !due(item, today)) return { streak: item.streak, next: item.next_day }
  const streak = choice === correct ? item.streak + 1 : 0
  const days = streak === 0 ? 1 : intervals[streak - 1]
  const next = days ? new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10) : null
  return { streak, next }
}

export async function reviewAnswer(db: Database, user: string, item: ReviewItem, choice: Choice, correct: Choice, today: string) {
  const { streak, next } = schedule(item, choice, correct, today)
  const write = item.revision === 0
    ? db.prepare(`INSERT INTO review_schedule (user_id, session_id, position, choice, streak, next_day, revision)
        VALUES (?, ?, ?, ?, ?, ?, 1) ON CONFLICT DO NOTHING`)
      .bind(user, item.session_id, item.position, choice, streak, next)
    : db.prepare(`UPDATE review_schedule SET choice = ?, streak = ?, next_day = ?, revision = revision + 1
        WHERE user_id = ? AND session_id = ? AND position = ? AND revision = ?`)
      .bind(choice, streak, next, user, item.session_id, item.position, item.revision)
  return (await write.run()).meta.changes === 1
}
