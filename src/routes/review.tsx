import { Hono } from 'hono'
import type { AppEnv } from '../auth/access'
import { choices, getItemById, parseSubject, subjects, type Choice } from '../corpus/catalog'
import { filters, matches, reviewAnswer, reviewDay, reviewItems, type ReviewFilter } from '../study/review'
import { setMark } from '../study/store'
import { ReviewPage, RetryPage } from '../views/review'
import { pageError } from './study'

export const review = new Hono<AppEnv>()

function filterBy(value?: string): ReviewFilter {
  return value && Object.hasOwn(filters, value) ? value as ReviewFilter : 'marked'
}

review.get('/review', async c => {
  const subject = parseSubject(c.req.query('subject'))
  const attempts = await reviewItems(c.env.DB, c.get('userId'), subject)
  return c.html(<ReviewPage subject={subject} attempts={attempts} filter={filterBy(c.req.query('filter'))} today={reviewDay()} />)
})

review.post('/review/:id/unmark', async c => {
  const entry = getItemById(c.req.param('id'))
  if (!entry) return c.notFound()
  await setMark(c.env.DB, c.get('userId'), entry.item.group, false)
  return c.redirect(`/review?subject=${subjects[entry.form.subject].slug}`, 303)
})

review.get('/review/:id/practice', async c => {
  const entry = getItemById(c.req.param('id'))
  if (!entry) return c.notFound()
  const items = await reviewItems(c.env.DB, c.get('userId'), entry.form.subject)
  const current = items.find(item => item.item_id === entry.item.id)
  if (!current) return c.notFound()
  const filter = filterBy(c.req.query('filter'))
  const today = reviewDay()
  const result = current.revision > 0 && c.req.query('result') === String(current.revision)
  const next = items.find(item => item !== current && matches(item, filter, today) && matches(item, 'due', today))
  return c.html(<RetryPage {...entry} current={current} result={result} next={next} filter={filter} />)
})

review.post('/review/:id/practice', async c => {
  const entry = getItemById(c.req.param('id'))
  if (!entry) return c.notFound()
  const data = await c.req.parseBody({ all: true })
  const choice = data.choice as Choice
  if (!choices.includes(choice)) return pageError(c, 400, '回答を選んでください。')
  const user = c.get('userId')
  const items = await reviewItems(c.env.DB, user, entry.form.subject)
  const current = items.find(item => item.item_id === entry.item.id)
  if (!current) return c.notFound()
  if (data.session !== current.session_id || data.revision !== String(current.revision) ||
      !await reviewAnswer(c.env.DB, user, current, choice, entry.item.correct, reviewDay())) {
    return pageError(c, 409, '別の画面で回答が更新されました。復習一覧から開き直してください。')
  }
  const filter = filterBy(c.req.query('filter'))
  return c.redirect(`/review/${entry.item.id}/practice?filter=${filter}&result=${current.revision + 1}#result`, 303)
})
