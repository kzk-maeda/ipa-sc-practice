import { Hono, type Context } from 'hono'
import { stream } from 'hono/streaming'
import { z } from 'zod'
import { aiConfig } from '../ai/config'
import { generateDefinitions, generationLease, wordRequest } from '../ai/words'
import type { AppEnv } from '../auth/access'
import { getItemById } from '../corpus/catalog'
import { candidate, candidates } from '../vocabulary/candidates'
import { identify } from '../vocabulary/catalog'
import {
  concept, registerWords, registration, registrationWords, wordById, wordSources, type Word, type WordDraft,
} from '../vocabulary/store'
import { Layout } from '../views/layout'
import { WordConfirmation } from '../views/word-picker'
import { answeredTarget, pageError } from './study'

export const wordRegistration = new Hono<AppEnv>()
wordRegistration.get('/word-picker.js', c => c.env.ASSETS.fetch(c.req.raw))
wordRegistration.get('/vendor/catalog.js', c => c.env.ASSETS.fetch(c.req.raw))

// Reject C0 controls in pasted terms, including NUL and embedded newlines.
// oxlint-disable-next-line no-control-regex
const short = (size: number) => z.string().trim().max(size).refine(v => !/[\u0000-\u001f]/.test(v))
const many = z.union([z.string(), z.array(z.string()).max(8)]).optional().transform(v => v ? [v].flat() : [])
const selection = z.object({
  sessionId: z.uuid(), position: z.string().regex(/^[1-9]\d?$/), version: short(80),
  candidate: many, ocr: many, term: short(80).default(''), sense: short(60).default(''),
})
const confirmation = z.object({ requestId: z.uuid(), estimate: z.string().regex(/^\d{1,12}$/).transform(Number) })

function progress(cards: Word[]) {
  const pending = cards.filter(w => !w.definition && (w.generation_until ?? 0) > Date.now()).length
  const ready = cards.filter(w => w.definition).length
  return { created: cards.length, ready, pending, drafts: cards.length - pending - ready }
}

async function submit(c: Context<AppEnv>, preview: boolean) {
  const db = c.env.DB
  const user = c.get('userId')
  const raw = await c.req.parseBody({ all: true })
  const parsed = selection.safeParse(raw)
  const invalid = () => pageError(c, 400, '出典と用語を確認し、1〜8語を選んでください。')
  if (!parsed.success) return invalid()
  const data = parsed.data
  const target = await answeredTarget(c, data.sessionId, Number(data.position))
  if (!target || target.exam.version !== data.version) return c.notFound()
  if (!target.attempt) return pageError(c, 403, '採点後に単語を追加できます。')
  const { item } = target
  const list = candidates(item)
  const selected = new Map<string, WordDraft>()
  function add({ location, ...word }: ReturnType<typeof candidate>) {
    if (!selected.has(concept(word))) selected.set(concept(word), { ...word, source: {
      item_id: item.id, corpus_version: data.version, session_id: data.sessionId, location,
    } })
  }
  for (const id of data.candidate) {
    const found = list.find(w => concept(w) === id)
    if (!found) return invalid()
    add(found)
  }
  for (const value of data.ocr) {
    if (item.format !== 'booklet') return invalid()
    let pair: unknown
    try { pair = JSON.parse(value) } catch { return invalid() }
    const result = z.tuple([short(80).refine(Boolean), short(60)]).safeParse(pair)
    if (!result.success) return invalid()
    add(candidate(item, identify(...result.data), '冊子（本人確認）'))
  }
  if (data.term) {
    const word = identify(data.term, data.sense, item.format === 'text' ? item.title + item.prompt : '')
    const match = list.find(w => concept(w) === concept(word))
    add({ ...(match ?? candidate(item, word, '手入力')), location: '本人が追加' })
  }
  if (!selected.size || selected.size > 8) return invalid()
  const drafts = [...selected.values()]
  const config = aiConfig(c.env)
  const existing = await db.prepare(`SELECT concept FROM word_cards
    WHERE user_id = ? AND concept IN (${drafts.map(() => '?').join(',')})`)
    .bind(user, ...selected.keys()).all<{ concept: string }>()
  const known = new Set(existing.results.map(row => row.concept))
  const fresh = drafts.filter(word => !known.has(concept(word)))
  const cost = config && fresh.length ? wordRequest(config, fresh, item).reserve : 0
  if (preview) {
    const form = <WordConfirmation {...{ data, drafts, known, cost }} enabled={!!config} back={target.url} />
    if (c.req.header('X-Word-Preview') === 'inline') return c.html(form)
    return c.html(<Layout title="登録内容の確認" active="words" stylesheets={['/words.css']}>
      <section class="word-shell word-panel panel"><h1>登録内容の確認</h1>{form}</section>
    </Layout>)
  }
  const confirmed = confirmation.safeParse(raw)
  if (!confirmed.success) return invalid()
  const { requestId, estimate } = confirmed.data
  if (cost > estimate) return pageError(c, 409, '見積もりが変わりました。登録内容を再確認してください。')
  const receipt = await registerWords(db, user, requestId, drafts, Date.now(), config ? generationLease(config) : 0)
  if (receipt.state === 'conflict') return pageError(c, 409, '別の登録に使われた送信IDです。')
  // Restore the displayed order. The receipt is stored in random card ID order.
  const freshCards = drafts.flatMap(draft => receipt.created.filter(word =>
    word.generation_id === requestId && concept(word) === concept(draft)))
  const read = async () => progress(await registrationWords(db, user, requestId))
  const generate = async () => {
    if (!config || receipt.state !== 'created' || !freshCards.length) return
    // A simultaneous deletion must never cause inference above the confirmed estimate.
    if (wordRequest(config, freshCards, item).reserve > estimate) {
      await db.prepare('UPDATE word_cards SET generation_id = NULL, generation_until = NULL WHERE user_id = ? AND generation_id = ?')
        .bind(user, requestId).run()
      return
    }
    await generateDefinitions(db, user, requestId, freshCards, config, item)
  }
  if (c.req.header('Accept') === 'application/x-ndjson') {
    c.header('Content-Type', 'application/x-ndjson')
    return stream(c, async output => {
      const task = generate().catch(() => undefined)
      // Keep the same request alive on Workers if the learner moves to the next question.
      if (c.env.APP_ENV !== 'aws') c.executionCtx.waitUntil(task)
      await output.write(JSON.stringify(progress(receipt.created)) + '\n')
      await task
      await output.write(JSON.stringify(await read()) + '\n')
    })
  }
  await generate().catch(() => undefined)
  return c.redirect('/words?saved=' + (receipt.created.length ? 'added' : 'known'), 303)
}

wordRegistration.post('/words/registrations/preview', c => submit(c, true))
wordRegistration.post('/words/registrations', c => submit(c, false))
wordRegistration.get('/words/registrations/:id', async c => {
  const db = c.env.DB
  const user = c.get('userId')
  const id = c.req.param('id')
  if (!z.uuid().safeParse(id).success || !await registration(db, user, id)) return c.notFound()
  return c.json(progress(await registrationWords(db, user, id)))
})

wordRegistration.post('/words/:id/generate', async c => {
  const config = aiConfig(c.env)
  const db = c.env.DB
  const user = c.get('userId')
  const id = c.req.param('id')
  const word = await wordById(db, user, id)
  if (!word || !config) return c.notFound()
  const raw = await c.req.parseBody({ all: true })
  const source = (await wordSources(db, user, id))[0]
  const question = source && getItemById(source.item_id)
  const item = question?.form.version === source?.corpus_version ? question?.item : undefined
  const generation = crypto.randomUUID()
  const now = Date.now()
  const conflict = () => pageError(c, 409, '単語の状態が変わりました。単語帳から確認してください。')
  if (raw.revision !== String(word.revision) || raw.estimate !== String(wordRequest(config, [word], item).reserve)) return conflict()
  const leased = await db.prepare(`UPDATE word_cards SET generation_id = ?, generation_until = ?, revision = revision + 1
    WHERE user_id = ? AND id = ? AND definition = '' AND revision = ?
    AND (generation_until IS NULL OR generation_until <= ?)`)
    .bind(generation, now + generationLease(config), user, id, word.revision, now).run()
  if (!leased.meta.changes) return conflict()
  await generateDefinitions(db, user, generation, [{ ...word, revision: word.revision + 1 }], config, item).catch(() => undefined)
  return c.redirect('/words/' + id, 303)
})
