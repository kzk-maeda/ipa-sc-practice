import { Hono, type Context } from 'hono'
import { z } from 'zod'
import type { AppEnv } from '../auth/access'
import { aiConfig } from '../ai/config'
import { wordRequest } from '../ai/words'
import { categories, getItemById } from '../corpus/catalog'
import { editWord, exportWords, history, listWords, wordCsv, wordGenres } from '../vocabulary/library'
import { gradeWord, nextWord, registerWords, wordById, wordSources, wordSummary } from '../vocabulary/store'
import { identify } from '../vocabulary/catalog'
import type { Grade } from '../vocabulary/schedule'
import { NewWord, WordDetail, WordGenres, WordHistory, WordList, WordStudy } from '../views/words'
import { pageError } from './study'

export const words = new Hono<AppEnv>()
words.get('/word-study.js', c => c.env.ASSETS.fetch(c.req.raw))
words.get('/words.css', c => c.env.ASSETS.fetch(c.req.raw))

const short = (max: number) => z.string().trim().max(max).refine(text => !text.includes('\0'))
const fields = z.object({
  full_name: short(160), definition: short(600).refine(Boolean), tip: short(300),
  category: z.string().refine(key => key === 'unclassified' || Object.hasOwn(categories, key)),
  importance: z.string().regex(/^[0-3]$/).transform(Number),
})
const manual = fields.extend({ term: short(80).refine(Boolean), sense: short(60), requestId: z.uuid() })
const revision = z.string().regex(/^[1-9]\d{0,8}$/).transform(Number)
const conflict = (c: Context<AppEnv>) => pageError(c, 409, '単語の状態が変わりました。単語帳を開き直してください。')
const page = (c: Context<AppEnv>) => {
  const value = c.req.query('page') ?? ''
  return /^\d{1,6}$/.test(value) ? Number(value) : 0
}

words.get('/words', async c => {
  const user = c.get('userId')
  const now = Date.now()
  const { q, category, importance, state } = c.req.query()
  const filter = { q: q?.replaceAll('\0', '').slice(0, 80) ?? '', category: category?.replaceAll('\0', '') ?? '',
    importance: importance ?? '', state: state ?? '' }
  const [summary, cards] = await Promise.all([
    wordSummary(c.env.DB, user, now), listWords(c.env.DB, user, filter, now, page(c)),
  ])
  const notice = c.req.query('saved') === 'added' ? '単語を登録しました。' :
    c.req.query('saved') === 'known' ? '登録済みの単語です。以前の解説と履歴を維持しました。' : undefined
  return c.html(<WordList {...{ cards, summary, filter, now, notice }} page={page(c)} />)
})

words.get('/words/genres', async c => {
  const groups = await wordGenres(c.env.DB, c.get('userId'))
  return c.html(<WordGenres groups={groups} now={Date.now()} />)
})

words.get('/words/new', c => c.html(<NewWord />))
words.post('/words', async c => {
  const form = manual.safeParse(await c.req.parseBody({ all: true }))
  if (!form.success) return pageError(c, 400, '単語と解説を入力し、文字数を確認してください。')
  const { requestId, ...data } = form.data
  const identity = identify(data.term, data.sense)
  const result = await registerWords(c.env.DB, c.get('userId'), requestId, [{
    ...data, term: identity.term, sense: identity.sense, full_name: data.full_name || identity.full_name, reason: '',
  }], Date.now())
  if (result.state === 'conflict') return conflict(c)
  return c.redirect('/words?saved=' + (result.created.length ? 'added' : 'known'), 303)
})

words.get('/words/history', async c => {
  const rows = await history(c.env.DB, c.get('userId'), page(c))
  return c.html(<WordHistory rows={rows} page={page(c)} />)
})

words.get('/words/export/:format', async c => {
  const format = c.req.param('format')
  if (!['csv', 'json'].includes(format)) return c.notFound()
  const data = await exportWords(c.env.DB, c.get('userId'))
  c.header('Content-Disposition', 'attachment; filename="ipa-sc-words.' + format + '"')
  if (format === 'json') return c.json(data)
  return c.body(wordCsv(data), 200, { 'Content-Type': 'text/csv; charset=utf-8' })
})

words.get('/words/study', async c => {
  const db = c.env.DB
  const user = c.get('userId')
  const now = Date.now()
  const event = c.req.query('recorded')
  const [word, summary, log] = await Promise.all([
    nextWord(db, user, now), wordSummary(db, user, now),
    event && z.uuid().safeParse(event).success ? db.prepare(
      `SELECT c.due_at AS next_due FROM word_cards c JOIN word_reviews r
        ON c.user_id = r.user_id AND c.id = r.card_id AND c.last_event = r.event_id
        WHERE r.user_id = ? AND r.event_id = ?`)
      .bind(user, event).first<{ next_due: number }>() : null,
  ])
  const sources = word ? await wordSources(db, user, word.id) : []
  return c.html(<WordStudy {...{ word, summary, now, sources }} recorded={log?.next_due} />)
})

words.get('/words/:id', async c => {
  const id = c.req.param('id')
  const user = c.get('userId')
  const word = await wordById(c.env.DB, user, id)
  if (!word) return c.notFound()
  const [rows, sources] = await Promise.all([history(c.env.DB, user, 0, id), wordSources(c.env.DB, user, id)])
  const config = !word.definition && aiConfig(c.env)
  const source = sources[0]
  const question = source && getItemById(source.item_id)
  const item = question?.form.version === source?.corpus_version ? question?.item : undefined
  const estimate = config ? wordRequest(config, [word], item).reserve : undefined
  return c.html(<WordDetail {...{ word, rows, sources, estimate }} now={Date.now()} />)
})

words.post('/words/:id/reviews', async c => {
  const form = z.object({ revision, rating: z.string().regex(/^[1-4]$/), event: z.uuid() })
    .safeParse(await c.req.parseBody({ all: true }))
  if (!form.success) return pageError(c, 400, '評価を選び直してください。')
  const { rating, ...data } = form.data
  const saved = await gradeWord(c.env.DB, c.get('userId'), {
    ...data, rating: Number(rating) as Grade, id: c.req.param('id'),
  }, Date.now())
  if (!saved) return conflict(c)
  return c.redirect('/words/study?recorded=' + data.event, 303)
})

words.post('/words/:id/:action', async c => {
  const { id, action } = c.req.param()
  const user = c.get('userId')
  const db = c.env.DB
  const data = await c.req.parseBody({ all: true })
  const version = revision.safeParse(data.revision)
  if (!version.success) return conflict(c)
  if (action === 'edit') {
    const form = fields.safeParse(data)
    if (!form.success) return pageError(c, 400, '解説と分類を確認してください。')
    const word = await wordById(db, user, id)
    if (!word) return c.notFound()
    const reason = form.data.importance === word.importance ? word.reason : '自分で設定'
    if (!await editWord(db, user, id, version.data, { ...word, ...form.data, reason })) return conflict(c)
  } else {
    if (action !== 'pause' && action !== 'delete') return c.notFound()
    const command = action === 'pause' ? 'UPDATE word_cards SET paused = 1 - paused, revision = revision + 1' : 'DELETE FROM word_cards'
    const result = await db.prepare(command + ' WHERE user_id = ? AND id = ? AND revision = ?')
      .bind(user, id, version.data).run()
    if (!result.meta.changes) return conflict(c)
  }
  return c.redirect(action === 'delete' ? '/words' : '/words/' + id, 303)
})
