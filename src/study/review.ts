import { subjects, type Subject } from '../corpus/catalog'
import type { Database } from '../database'
import type { Attempt } from './store'

// A mark belongs to a question across sessions. Open its most recent answer,
// even if it is outside both the recent history and the category sample.
export async function markedAttempts(db: Database, user: string, subject: Subject) {
  const { results } = await db.prepare(`
    WITH ranked AS (
      SELECT a.*, ROW_NUMBER() OVER (
        PARTITION BY a.item_group ORDER BY a.answered_at DESC, a.rowid DESC
      ) AS rank
      FROM attempts a JOIN study_sessions s ON s.id = a.session_id
      JOIN review_marks m ON m.user_id = s.user_id AND m.item_group = a.item_group
      WHERE s.user_id = ? AND s.form_id LIKE ?
    )
    SELECT * FROM ranked WHERE rank = 1 ORDER BY answered_at DESC, item_group`)
    .bind(user, `${subjects[subject].slug}:%`).all<Attempt>()
  return results
}
