import { Hono } from 'hono'
import type { AppEnv } from '../auth/access'
import { getItemById, parseSubject, subjects } from '../corpus/catalog'
import { markedAttempts } from '../study/review'
import { setMark } from '../study/store'
import { ReviewPage } from '../views/review'

export const review = new Hono<AppEnv>()

review.get('/review', async c => {
  const subject = parseSubject(c.req.query('subject'))
  const attempts = await markedAttempts(c.env.DB, c.get('userId'), subject)
  return c.html(<ReviewPage subject={subject} attempts={attempts} />)
})

review.post('/review/:id/unmark', async c => {
  const entry = getItemById(c.req.param('id'))
  if (!entry) return c.notFound()
  await setMark(c.env.DB, c.get('userId'), entry.item.group, false)
  return c.redirect(`/review?subject=${subjects[entry.form.subject].slug}`, 303)
})
