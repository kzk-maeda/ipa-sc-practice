import type { Database } from '../database'
import { csvRow } from '../study/export'
import { ratingNames } from './schedule'
import { importanceNames, type Review, type Source, type Word, type WordFields } from './store'

export const pageSize = 25
export const statuses = { new: '未学習', due: '復習の時間', waiting: '復習待ち', paused: '一時停止', draft: '解説待ち' }
export type Filter = { category?: string; importance?: string; state?: string; q?: string }

type GenreWord = Pick<Word, 'id' | 'term' | 'sense' | 'importance' | 'paused' | 'due_at' | 'generation_until'> & {
  ready: number
}
export type WordGenre = { category: string; total: number; words: GenreWord[] }

export async function wordGenres(db: Database, user: string) {
  // Bound each section independently. A large category must not hide smaller ones.
  const rows = await db.prepare(`SELECT * FROM (
    SELECT category, id, term, sense, importance, paused, due_at, generation_until,
      CASE WHEN definition <> '' THEN 1 ELSE 0 END AS ready,
      COUNT(*) OVER (PARTITION BY category) AS total,
      ROW_NUMBER() OVER (PARTITION BY category ORDER BY LOWER(term), sense, id) AS position
    FROM word_cards WHERE user_id = ?
  ) AS ranked WHERE position <= 8 ORDER BY total DESC, category, position`)
    .bind(user).all<GenreWord & { category: string; total: number }>()
  const groups = new Map<string, WordGenre>()
  for (const row of rows.results) {
    const { category, total } = row
    if (!groups.has(category)) groups.set(category, { category, total, words: [] })
    groups.get(category)!.words.push(row)
  }
  return [...groups.values()]
}

export async function listWords(db: Database, user: string, filter: Filter, now: number, page: number) {
  const criteria = ['user_id = ?']
  const bindings: (string | number)[] = [user]
  if (filter.category) {
    criteria.push('category = ?')
    bindings.push(filter.category)
  }
  if (filter.importance && /^[0-3]$/.test(filter.importance)) {
    criteria.push('importance = ?')
    bindings.push(Number(filter.importance))
  }
  if (filter.q?.trim()) {
    const key = '%' + filter.q.trim().replace(/[!%_]/g, '!$&') + '%'
    criteria.push("(LOWER(term) LIKE LOWER(?) ESCAPE '!' OR LOWER(full_name) LIKE LOWER(?) ESCAPE '!' OR LOWER(sense) LIKE LOWER(?) ESCAPE '!')")
    bindings.push(key, key, key)
  }
  if (filter.state === 'paused') criteria.push('paused = 1')
  if (filter.state === 'draft') criteria.push("definition = ''")
  if (filter.state === 'new' || filter.state === 'due' || filter.state === 'waiting') {
    criteria.push("paused = 0 AND definition <> ''")
    if (filter.state === 'new') criteria.push('due_at IS NULL')
    else {
      criteria.push(filter.state === 'due' ? 'due_at <= ?' : 'due_at > ?')
      bindings.push(now)
    }
  }
  return (await db.prepare(`SELECT * FROM word_cards WHERE ${criteria.join(' AND ')}
    ORDER BY created_at DESC, id LIMIT ? OFFSET ?`).bind(...bindings, pageSize + 1, pageSize * page).all<Word>()).results
}

export type History = Review & { term: string; sense: string; scheduled: number }
export async function history(db: Database, user: string, page: number, cardId?: string) {
  const query = db.prepare(`SELECT r.*, w.term, w.sense,
      CASE WHEN r.event_id = w.last_event THEN w.due_at ELSE r.next_due END AS scheduled FROM word_reviews r
    JOIN word_cards w ON w.id = r.card_id AND w.user_id = r.user_id
    WHERE r.user_id = ? ${cardId ? 'AND r.card_id = ?' : ''}
    ORDER BY reviewed_at DESC, event_id LIMIT ? OFFSET ?`)
  return (await query.bind(user, ...cardId ? [cardId] : [], pageSize + 1, page * pageSize).all<History>()).results
}

export async function editWord(db: Database, user: string, id: string, revision: number, d: WordFields) {
  // A manual edit supersedes an in-flight definition. Never reset the schedule.
  return (await db.prepare(`UPDATE word_cards SET full_name = ?, category = ?, importance = ?, reason = ?,
    definition = ?, tip = ?, author = 'manual', generation_id = NULL, generation_until = NULL, revision = revision + 1
    WHERE user_id = ? AND id = ? AND revision = ?`)
    .bind(d.full_name, d.category, d.importance, d.reason, d.definition, d.tip, user, id, revision).run()).meta.changes === 1
}

export async function exportWords(db: Database, user: string) {
  // Explicit projections keep internal user/session IDs and request details private.
  const [cards, sources, reviews] = await db.batch([
    db.prepare(`SELECT id,term,sense,full_name,category,importance,reason,definition,tip,author,created_at,paused,due_at
      FROM word_cards WHERE user_id = ? ORDER BY created_at,id`).bind(user),
    db.prepare(`SELECT card_id,item_id,corpus_version,location FROM word_sources WHERE user_id = ?`).bind(user),
    db.prepare(`SELECT card_id,rating,reviewed_at,next_due,algorithm FROM word_reviews
      WHERE user_id = ? ORDER BY reviewed_at,event_id`).bind(user),
  ])
  return {
    schemaVersion: 1,
    cards: cards.results as Pick<Word, keyof WordFields | 'id' | 'author' | 'created_at' | 'paused' | 'due_at'>[],
    sources: sources.results as (Omit<Source, 'session_id'> & { card_id: string })[],
    reviews: reviews.results as Pick<Review, 'card_id' | 'rating' | 'reviewed_at' | 'next_due' | 'algorithm'>[],
  }
}

export function wordCsv(data: Awaited<ReturnType<typeof exportWords>>) {
  const sources = new Map<string, string[]>()
  for (const s of data.sources) sources.set(s.card_id, [...sources.get(s.card_id) ?? [], s.item_id])
  const cards = new Map(data.cards.map(c => [c.id, c]))
  const lines = [csvRow('種別','単語','文脈','正式名称','分野','重要度','解説','覚えるポイント','出典','日時（UTC）','評価','次回（UTC）')]
  const date = (t: number | null) => t == null ? '' : new Date(t).toISOString()
  for (const c of data.cards) lines.push(csvRow('登録', c.term, c.sense, c.full_name, c.category,
    importanceNames[c.importance], c.definition, c.tip, sources.get(c.id)?.join(' ') ?? '', date(c.created_at), '', date(c.due_at)))
  for (const r of data.reviews) {
    const c = cards.get(r.card_id)!
    lines.push(csvRow('評価', c.term, c.sense, '', '', '', '', '', '', date(r.reviewed_at), ratingNames[r.rating], date(r.next_due)))
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}
