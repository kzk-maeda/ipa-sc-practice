import { Hono } from 'hono'
import type { AppEnv } from '../auth/access'
import { afternoonUrl, findAfternoon } from '../corpus/afternoon'
import { afternoonHistory, afternoonWork, assessWork, saveDraft } from '../study/afternoon'
import { AfternoonCatalog, AfternoonExercise, DraftConflict, sectionLimit } from '../views/afternoon'
import { pageError } from './study'

export const afternoon = new Hono<AppEnv>()

function readRevision(value: unknown) {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,8})$/.test(value)) return null
  return Number(value)
}

afternoon.get('/afternoon', async c => {
  return c.html(<AfternoonCatalog work={await afternoonHistory(c.env.DB, c.get('userId'))} />)
})

afternoon.get('/afternoon/:paper/:number', async c => {
  const entry = findAfternoon(c.req.param('paper'), c.req.param('number'))
  if (!entry) return c.notFound()
  const work = await afternoonWork(c.env.DB, c.get('userId'), entry.paper.id, entry.item.number)
  const view = c.req.query('view')
  const material = work && (view === 'answers' || view === 'commentary') ? view : 'questions'
  const answers = work ? JSON.parse(work.answers) as string[] : Array<string>(entry.item.sections).fill('')
  return c.html(<AfternoonExercise {...entry} answers={answers} revision={work?.revision ?? 0} assessment={work?.assessment ?? null}
    material={material} saved={!!work && c.req.query('saved') === '1'} />)
})

afternoon.post('/afternoon/:paper/:number', async c => {
  const entry = findAfternoon(c.req.param('paper'), c.req.param('number'))
  if (!entry) return c.notFound()
  const { paper, item } = entry
  const data = await c.req.parseBody({ all: true })
  const revision = readRevision(data.revision)
  const answers: string[] = []
  for (let i = 1; i <= item.sections; i++) {
    const value = data[`answer${i}`]
    if (typeof value !== 'string') return pageError(c, 400, '各設問の入力欄を確認してください。')
    const answer = value.replace(/\r\n/g, '\n').trim()
    if (answer.length > sectionLimit || answer.includes('\0')) return pageError(c, 400, `設問${i}の入力内容を確認してください（${sectionLimit}字まで）。`)
    answers.push(answer)
  }
  if (!answers.some(Boolean)) return pageError(c, 400, '答案を少なくとも1か所に入力してください。')
  if (revision === null || (data.intent !== 'draft' && data.intent !== 'compare')) return pageError(c, 400, '保存方法を確認してください。')
  const ok = await saveDraft(c.env.DB, c.get('userId'), paper.id, item.number, revision, answers)
  if (!ok) return c.html(<DraftConflict {...entry} answers={answers} />, 409)
  return c.redirect(`${afternoonUrl(paper, item)}?saved=1${data.intent === 'compare' ? '&view=answers' : ''}`, 303)
})

afternoon.post('/afternoon/:paper/:number/assessment', async c => {
  const entry = findAfternoon(c.req.param('paper'), c.req.param('number'))
  if (!entry) return c.notFound()
  const { paper, item } = entry
  const data = await c.req.parseBody({ all: true })
  const revision = readRevision(data.revision)
  const rating = data.assessment
  if (!revision || (rating !== 'understood' && rating !== 'revisit')) return pageError(c, 400, '答案を保存して自己評価を選んでください。')
  if (!await assessWork(c.env.DB, c.get('userId'), paper.id, item.number, revision, rating)) return pageError(c, 409, '別の画面で答案が更新されました。最新の答案を確認してから自己評価してください。')
  return c.redirect(`${afternoonUrl(paper, item)}?view=answers&saved=1`, 303)
})
