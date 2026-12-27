import type { Database } from '../database'
import { algorithm, nextMemory, type Grade } from './schedule'

export const importanceNames = ['未判定', '補足', '中', '高'] as const
export type WordFields = {
  term: string; sense: string; full_name: string; category: string; importance: number
  reason: string; definition: string; tip: string
}
export type Word = WordFields & {
  id: string; author: 'manual' | 'draft' | 'ai'; registration_id: string; created_at: number
  generation_id: string | null; generation_until: number | null
  paused: number; revision: number; memory: string | null; due_at: number | null
}
export type Source = { item_id: string; corpus_version: string; session_id: string; location: string }
export type WordDraft = WordFields & { source?: Source }
export type Review = {
  event_id: string; card_id: string; revision: number; rating: Grade; reviewed_at: number
  next_due: number; memory: string; previous_memory: string | null; algorithm: string
}

export function normalize(text: string) {
  return text.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
}

export function concept(word: Pick<WordFields, 'term' | 'sense'>) {
  return JSON.stringify([normalize(word.term), normalize(word.sense)])
}

export function wordById(db: Database, user: string, id: string) {
  return db.prepare('SELECT * FROM word_cards WHERE user_id = ? AND id = ?').bind(user, id).first<Word>()
}

export async function wordSources(db: Database, user: string, id: string) {
  return (await db.prepare('SELECT * FROM word_sources WHERE user_id = ? AND card_id = ? ORDER BY item_id')
    .bind(user, id).all<Source>()).results
}

export function registration(db: Database, user: string, id: string) {
  return db.prepare('SELECT nonce, payload_hash FROM word_registrations WHERE user_id = ? AND id = ?')
    .bind(user, id).first<{ nonce: string; payload_hash: string }>()
}

export async function registrationWords(db: Database, user: string, id: string) {
  return (await db.prepare('SELECT * FROM word_cards WHERE user_id = ? AND registration_id = ? ORDER BY id')
    .bind(user, id).all<Word>()).results
}

export async function registerWords(
  db: Database, user: string, id: string, drafts: WordDraft[], now: number, leaseMs = 0,
) {
  // Hash the submitted intent, never time, generated IDs or provider results.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(drafts)))
  const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
  const nonce = crypto.randomUUID()
  const batch = [db.prepare(`INSERT INTO word_registrations (user_id,id,nonce,payload_hash,created_at)
    VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING`).bind(user, id, nonce, hash, now)]
  // Gate all writes on the winning nonce in the same transaction on D1 and PG.
  const owns = 'EXISTS (SELECT 1 FROM word_registrations WHERE user_id = ? AND id = ? AND nonce = ?)'
  for (const d of drafts) {
    const key = concept(d)
    const pending = !d.definition && leaseMs > 0
    batch.push(db.prepare(`INSERT INTO word_cards (user_id,id,concept,term,sense,full_name,category,importance,
        reason,definition,tip,author,registration_id,created_at,generation_id,generation_until)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${owns}
      ON CONFLICT(user_id,concept) DO NOTHING`).bind(user, crypto.randomUUID(), key, d.term, d.sense,
      d.full_name, d.category, d.importance, d.reason, d.definition, d.tip, d.definition ? 'manual' : 'draft',
      id, now, pending ? id : null, pending ? now + leaseMs : null, user, id, nonce))
    if (d.source) {
      const s = d.source
      batch.push(db.prepare(`INSERT INTO word_sources (user_id,card_id,item_id,corpus_version,session_id,location)
        SELECT user_id,id,?,?,?,? FROM word_cards WHERE user_id = ? AND concept = ? AND ${owns}
        ON CONFLICT DO NOTHING`).bind(s.item_id, s.corpus_version, s.session_id, s.location, user, key, user, id, nonce))
      batch.push(db.prepare(`UPDATE word_cards SET importance = ?, reason = ?
        WHERE user_id = ? AND concept = ? AND importance < ? AND author <> 'manual' AND ${owns}`)
        .bind(d.importance, d.reason, user, key, d.importance, user, id, nonce))
    }
  }
  await db.batch(batch)
  const receipt = await registration(db, user, id)
  if (receipt?.payload_hash !== hash) return { state: 'conflict' as const, created: [] }
  return { state: receipt.nonce === nonce ? 'created' as const : 'replay' as const,
    created: await registrationWords(db, user, id) }
}

export async function wordSummary(db: Database, user: string, now: number) {
  const row = await db.prepare(`SELECT COUNT(*) AS total,
    COUNT(CASE WHEN paused = 0 AND definition <> '' AND due_at IS NULL THEN 1 END) AS fresh,
    COUNT(CASE WHEN paused = 0 AND definition <> '' AND due_at <= ? THEN 1 END) AS due,
    MIN(CASE WHEN paused = 0 AND definition <> '' AND due_at > ? THEN due_at END) AS upcoming,
    COUNT(CASE WHEN definition = '' THEN 1 END) AS drafts
    FROM word_cards WHERE user_id = ?`).bind(now, now, user)
    .first<{ total: number; fresh: number; due: number; upcoming: number | null; drafts: number }>()
  return row!
}
export type WordSummary = Awaited<ReturnType<typeof wordSummary>>

export function nextWord(db: Database, user: string, now: number) {
  return db.prepare(`SELECT * FROM word_cards WHERE user_id = ? AND paused = 0 AND definition <> ''
    AND (due_at IS NULL OR due_at <= ?)
    ORDER BY CASE WHEN due_at IS NULL THEN 1 ELSE 0 END, due_at, importance DESC, created_at, id LIMIT 1`)
    .bind(user, now).first<Word>()
}

export type GradeInput = { id: string; event: string; rating: Grade; revision: number }

export async function gradeWord(db: Database, user: string, input: GradeInput, now: number) {
  const { id, revision, event, rating } = input
  const prior = async () => {
    const row = await db.prepare('SELECT * FROM word_reviews WHERE user_id = ? AND event_id = ?')
      .bind(user, event).first<Review>()
    return row && row.card_id === id && row.rating === rating && row.revision === revision ? row : null
  }
  const card = await wordById(db, user, id)
  if (!card || card.revision !== revision || card.paused || !card.definition ||
    (card.due_at !== null && card.due_at > now)) return prior()
  const next = nextMemory(card.memory, now, rating)
  // Only insert a log for the successful compare-and-set. A replay has no
  // effect, even if the client retries after a different card has been served.
  await db.batch([
    db.prepare(`UPDATE word_cards SET memory = ?, due_at = ?, last_event = ?, revision = revision + 1
      WHERE user_id = ? AND id = ? AND revision = ? AND paused = 0 AND definition <> ''
        AND (due_at IS NULL OR due_at <= ?)
        AND NOT EXISTS (SELECT 1 FROM word_reviews WHERE user_id = ? AND event_id = ?)`)
      .bind(next.memory, next.due, event, user, id, revision, now, user, event),
    db.prepare(`INSERT INTO word_reviews (user_id,event_id,card_id,revision,rating,reviewed_at,
        previous_memory,memory,next_due,algorithm)
      SELECT user_id,last_event,id,?,?,?,?,memory,due_at,? FROM word_cards
      WHERE user_id = ? AND id = ? AND revision = ? AND last_event = ?
      ON CONFLICT(user_id,event_id) DO NOTHING`)
      .bind(revision, rating, now, card.memory, algorithm, user, id, revision + 1, event),
  ])
  return prior()
}

export async function knownConcepts(db: Database, user: string, keys: string[]) {
  if (!keys.length) return new Set<string>()
  const { results } = await db.prepare(`SELECT concept FROM word_cards
    WHERE user_id = ? AND concept IN (${keys.map(() => '?').join(',')})`)
    .bind(user, ...keys).all<{ concept: string }>()
  return new Set(results.map(row => row.concept))
}

export async function leaseGeneration(
  db: Database, user: string, word: Word, generation: string, now: number, leaseMs: number,
) {
  const { meta } = await db.prepare(`UPDATE word_cards SET generation_id = ?, generation_until = ?, revision = revision + 1
    WHERE user_id = ? AND id = ? AND definition = '' AND revision = ?
    AND (generation_until IS NULL OR generation_until <= ?)`)
    .bind(generation, now + leaseMs, user, word.id, word.revision, now).run()
  return Boolean(meta.changes)
}

export async function releaseGeneration(db: Database, user: string, generation: string) {
  await db.prepare('UPDATE word_cards SET generation_id = NULL, generation_until = NULL WHERE user_id = ? AND generation_id = ?')
    .bind(user, generation).run()
}

export function recordedDue(db: Database, user: string, event: string) {
  return db.prepare(`SELECT c.due_at AS next_due FROM word_cards c JOIN word_reviews r
    ON c.user_id = r.user_id AND c.id = r.card_id AND c.last_event = r.event_id
    WHERE r.user_id = ? AND r.event_id = ?`)
    .bind(user, event).first<{ next_due: number }>()
}

export async function changeWordState(db: Database, user: string, id: string, revision: number, action: 'pause' | 'delete') {
  const command = action === 'pause' ? 'UPDATE word_cards SET paused = 1 - paused, revision = revision + 1' : 'DELETE FROM word_cards'
  const { meta } = await db.prepare(command + ' WHERE user_id = ? AND id = ? AND revision = ?')
    .bind(user, id, revision).run()
  return Boolean(meta.changes)
}
