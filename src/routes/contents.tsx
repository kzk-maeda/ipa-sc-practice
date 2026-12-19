import { Hono } from 'hono'
import type { AppEnv } from '../auth/access'
import { attacks } from '../contents/attacks'
import { collections, lessonUrl } from '../contents/catalog'
import { ContentIndex, LessonPage } from '../views/contents'

export const contents = new Hono<AppEnv>()

contents.get('/contents.css', c => c.env.ASSETS.fetch(c.req.raw))
contents.get('/quiz.js', c => c.env.ASSETS.fetch(c.req.raw))
contents.get('/attacks.css', c => c.env.ASSETS.fetch(c.req.raw))
contents.get('/attacks.js', c => c.env.ASSETS.fetch(c.req.raw))

contents.get('/contents', c => c.html(<ContentIndex />))
contents.get('/contents/:collection', c => {
  const selected = collections.find(item => item.slug === c.req.param('collection'))
  return selected ? c.html(<ContentIndex selected={selected} />) : c.notFound()
})
contents.get('/contents/:collection/:slug', c => {
  const collection = collections.find(item => item.slug === c.req.param('collection'))
  const lesson = collection?.lessons.find(item => item.slug === c.req.param('slug'))
  return collection && lesson ? c.html(<LessonPage collection={collection} lesson={lesson} />) : c.notFound()
})

// Keep existing bookmarks pointing to the same lessons.
contents.get('/attacks', c => c.redirect(lessonUrl(attacks, attacks.lessons[0].slug)))
contents.get('/attacks/:slug', c => {
  const lesson = attacks.lessons.find(item => item.slug === c.req.param('slug'))
  return lesson ? c.redirect(lessonUrl(attacks, lesson.slug)) : c.notFound()
})
