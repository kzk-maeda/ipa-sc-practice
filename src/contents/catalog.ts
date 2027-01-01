import { afternoon } from './afternoon'
import { database } from './database'
import { storage } from './storage'
import { foundations } from './foundations'
import { attacks } from './attacks'
import { cryptoAuth } from './crypto-auth'
import { law } from './law'
import type { Collection, Lesson } from './types'

export const collections: Collection[] = [attacks, cryptoAuth, law, foundations, afternoon, storage, database]

export function collectionUrl(collection: Collection) {
  return `/contents/${collection.slug}`
}

export function lessonUrl(collection: Collection, slug: string) {
  return `${collectionUrl(collection)}/${slug}`
}

export function relatedLessons(current: Collection, lesson: Lesson) {
  return lesson.related?.map(link => {
    const collection = link.collection
      ? collections.find(item => item.slug === link.collection)
      : current
    if (!collection) throw new Error(`Unknown collection: ${link.collection}`)
    return { href: lessonUrl(collection, link.slug), label: link.label }
  })
}

export function lessonsForQuestion(itemId: string) {
  return collections.flatMap(collection => collection.lessons
    .filter(lesson => lesson.questions?.includes(itemId))
    .map(lesson => ({
      href: lessonUrl(collection, lesson.slug),
      summary: lesson.summary,
      label: lesson.name + (lesson.kind === 'attack-diagram' ? 'の図解' : 'の解説'),
    })))
}

export function lessonsForAfternoon(paper: string, number: number) {
  return collections.flatMap(collection => collection.lessons
    .filter(lesson => lesson.examples?.some(ref => ref.paper === paper && ref.number === number))
    .map(lesson => ({ href: lessonUrl(collection, lesson.slug), label: lesson.name })))
}
