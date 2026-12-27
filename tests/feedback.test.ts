import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { afternoonFeedback, feedbackInput } from '../src/ai/afternoon'
import { aiConfig, type ErgoInference } from '../src/ai/config'
import { monthlyCosts } from '../src/ai/store'
import { afternoonPapers } from '../src/corpus/afternoon'
import type { Database, Statement } from '../src/database'
import { app } from '../src/index'
import { assessWork, saveDraft } from '../src/study/afternoon'

const site = 'http://localhost'
const user = 'local-learner'
const paper = afternoonPapers[0]
const item = paper.cases[0]
const answers = ['できない', '', '出力時の対策💡', '']
const url = `${site}/afternoon/${paper.id}/${item.number}`

function fixture(infer: ErgoInference) {
  const sqlite = new DatabaseSync(':memory:')
  for (const migration of ['0003_ai_requests', '0004_afternoon_work', '0007_ai_web_evidence', '0008_ai_purpose']) {
    sqlite.exec(readFileSync(`migrations/${migration}.sql`, 'utf8'))
  }
  function prepare(sql: string, values: (string | number | null)[] = []): Statement {
    const stmt = sqlite.prepare(sql)
    return {
      bind: (...bound) => prepare(sql, bound),
      first: async <T>() => stmt.get(...values) as T ?? null,
      all: async <T>() => ({ results: stmt.all(...values) as T[] }),
      run: async () => ({ meta: { changes: Number(stmt.run(...values).changes) } }),
    }
  }
  const db: Database = { prepare, batch: async () => { throw new Error('unexpected batch') } }
  const env = { APP_ENV: 'local', AI_MODE: 'ergo', ERGO_INFERENCE: infer, DB: db, ASSETS: { fetch: async () => new Response() } }
  const review = async () => (await app.request(url + '?view=answers', {}, env)).text()
  const token = async () => /name="requestId" value="([^"]+)"/.exec(await review())![1]
  const post = (requestId: string, revision = '1') => app.request(url + '/feedback', {
    method: 'POST', headers: { Origin: site }, body: new URLSearchParams({ requestId, revision, answer1: 'すり替え' }),
  }, env)
  return { sqlite, db, env, review, token, post }
}

test('every afternoon case has exactly one reference note per section', () => {
  for (const paper of afternoonPapers) for (const item of paper.cases) {
    const data = JSON.parse(feedbackInput(paper, item, Array(item.sections).fill(''))!)
    assert.equal(data.設問別の答案.length, item.sections)
    assert.equal(data.出典, `${paper.label} ${paper.part} 問${item.number} ${item.title}`)
    assert.doesNotMatch(JSON.stringify(data), /https?:|<script/i)
  }
})

test('feedback uses only the saved answers, deduplicates overlapping requests and isolates changes', async t => {
  let start!: () => void
  let finish!: () => void
  const started = new Promise<void>(resolve => { start = resolve })
  const completed = new Promise<void>(resolve => { finish = resolve })
  const calls: string[] = []
  const { sqlite, db, env, review, token, post } = fixture(async (instructions, input) => {
    calls.push(instructions + input)
    start()
    await completed
    return { answer: '**設問1の添削**', usage: { input: 100, output: 100 }, incomplete: false }
  })
  t.after(() => sqlite.close())
  assert.equal((await post('fake')).status, 409)
  await saveDraft(db, user, paper.id, item.number, 0, answers)
  const id = await token()
  assert.equal((await post(id, '2')).status, 409)
  assert.equal((await post('fake')).status, 409)
  assert.equal(calls.length, 0)
  const first = post(id)
  await started
  assert.match(await review(), /添削中/)
  assert.equal((await post(id)).status, 303)
  finish()
  assert.equal((await first).status, 303)
  assert.equal((await post(id)).status, 303)
  assert.equal(calls.length, 1)
  assert.match(calls[0], /仕組み・識別・防御/)
  assert.match(calls[0], /字数・要点・改善例/)
  assert.match(calls[0], /"答案":"出力時の対策💡","欄全体の文字数":7/)
  assert.match(calls[0], /CSP/)
  assert.doesNotMatch(calls[0], /すり替え|SBOM|local-learner/)
  assert.equal((await monthlyCosts(db, user, Date.now())).total, 440)
  assert.match(await review(), /<strong>設問1の添削<\/strong>/)
  await assessWork(db, user, paper.id, item.number, 1, 'revisit')
  assert.match(await review(), /設問1の添削/)
  const config = aiConfig(env)!
  assert.equal((await afternoonFeedback(db, config, 'other', paper, item, answers))?.state, 'ready')
  assert.equal((await afternoonFeedback(db, config, user, paper, paper.cases[1], answers))?.state, 'ready')
  await saveDraft(db, user, paper.id, item.number, 2, ['変更', '', '', ''])
  assert.doesNotMatch(await review(), /設問1の添削/)
  assert.equal((await post(id, '3')).status, 409)
  await saveDraft(db, user, paper.id, item.number, 3, answers)
  assert.match(await review(), /設問1の添削/)
  sqlite.exec('UPDATE ai_requests SET finished_at = 1')
  assert.doesNotMatch(await review(), /設問1の添削/)
  assert.notEqual(await token(), id)
  assert.equal(calls.length, 1)
})

test('provider failures allow an explicit retry without reusing a failed submission', async t => {
  let calls = 0
  const { sqlite, db, review, token, post } = fixture(async () => {
    if (++calls === 1) throw new Error('failure')
    return { answer: '添削完了', usage: null, incomplete: false }
  })
  t.after(() => sqlite.close())
  await saveDraft(db, user, paper.id, item.number, 0, answers)
  const failed = await token()
  assert.match((await post(failed)).headers.get('Location')!, /feedbackError=provider/)
  assert.match(await review(), /添削を再依頼する/)
  assert.equal((await post(failed)).status, 409)
  assert.equal(calls, 1)
  await post(await token())
  assert.equal(calls, 2)
  assert.match(await review(), /添削完了/)
})

test('multipart field submissions preserve old answers beyond 8 KiB and reject forged choices', async t => {
  const { sqlite, db, env } = fixture(async () => { throw new Error('saving answers must not start AI') })
  t.after(() => sqlite.close())
  const form = new FormData()
  form.set('format', 'fields-v1')
  form.set('revision', '0')
  form.set('intent', 'draft')
  for (let n = 1; n <= item.sections; n++) form.set('answer' + n, '旧'.repeat(350))
  form.set('s1-a', 'どちらでも')
  for (const slot of ['s2-1', 's2-2-c', 's2-3-d', 's2-4-e', 's2-4-f', 's2-4-g', 's2-5', 's3-1-h', 's3-2-i', 's3-3', 's4-j']) {
    form.set(slot, '答'.repeat(350))
  }
  const send = (path = url) => app.request(path, { method: 'POST', headers: { Origin: site }, body: form }, env)
  assert.equal((await send()).status, 400)
  form.set('s1-a', 'できる')
  assert.equal((await send()).status, 303)
  const saved = await db.prepare('SELECT answers FROM afternoon_work').bind().first<{ answers: string }>()
  assert.ok(saved)
  const data = JSON.parse(saved.answers)
  assert.equal(data.legacy[0], '旧'.repeat(350))
  assert.equal(data.fields['s2-4-g'], '答'.repeat(350))
  assert.equal((await send(url + '/assessment')).status, 413)
})
