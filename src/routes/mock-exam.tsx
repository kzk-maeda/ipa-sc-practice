import { Hono } from 'hono'
import type { AppEnv } from '../auth/access'
import { choices, getExam, type Choice } from '../corpus/catalog'
import { beginExam, examHistory, examState, readExam, saveExam } from '../study/mock-exam'
import { ExamIntro, ExamPage } from '../views/mock-exam'

export const mockExams = new Hono<AppEnv>()
mockExams.get('/mock-exam.js', c => c.env.ASSETS.fetch(c.req.raw))

mockExams.get('/mock-exams', async c => {
  const exam = getExam(c.req.query('form'))
  if (!exam) return c.notFound()
  const history = await examHistory(c.env.DB, c.get('userId'), exam)
  return c.html(<ExamIntro exam={exam} history={history} />)
})

mockExams.post('/mock-exams', async c => {
  const { form, id } = await c.req.parseBody({ all: true })
  const exam = getExam(form)
  if (!exam || typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return c.notFound()
  if (!await beginExam(c.env.DB, c.get('userId'), id, exam)) return c.notFound()
  return c.redirect(`/mock-exams/${id}`, 303)
})

mockExams.on(['GET', 'POST'], '/mock-exams/:id', async c => {
  const user = c.get('userId')
  const row = await readExam(c.env.DB, user, c.req.param('id'))
  const exam = row && getExam(row.form_id, row.corpus_version)
  if (!row || !exam) return c.notFound()
  const data = c.req.method === 'POST' ? await c.req.parseBody({ all: true }) : null
  const state = examState(exam, row, Date.now())
  const url = `/mock-exams/${row.id}`
  const page = (conflict = false) => <ExamPage exam={exam} id={row.id} revision={row.revision} state={state}
    review={Number(c.req.query('review'))} conflict={conflict} />
  if (!data) return c.html(page(c.req.query('conflict') === '1'))
  if (state.finished) return data.target === 'save' ? c.json({ finished: true }) : c.redirect(url, 303)
  if (data.revision !== String(row.revision)) return c.html(page(true), 409)

  const { sheet } = state
  const { target, choice } = data
  if (sheet.position) {
    if (choice !== '' && !choices.includes(choice as Choice)) return c.text('選択肢を確認してください。', 400)
    const answer = sheet.answers[sheet.position - 1]
    answer.choice = (choice || null) as Choice | null
    answer.flagged = data.flagged === '1'
  }
  const submit = target === 'submit' && !sheet.position
  if (!submit && target !== 'save') {
    if (typeof target !== 'string' || !/^\d+$/.test(target) || Number(target) > exam.questionCount) {
      return c.text('移動先を確認してください。', 400)
    }
    sheet.position = Number(target)
  }
  const saved = await saveExam(c.env.DB, user, row, sheet, submit)
  if (!saved) {
    if (target === 'save') return c.json({ conflict: true }, 409)
    return c.redirect(`${url}?conflict=1`, 303)
  }
  return target === 'save' ? c.json({ revision: row.revision + 1 }) : c.redirect(url, 303)
})
