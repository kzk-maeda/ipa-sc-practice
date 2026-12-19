import { attacks } from './attacks'
import { cryptoAuth } from './crypto-auth'
import { law } from './law'
import type { Collection } from './types'

export const collections: Collection[] = [attacks, cryptoAuth, law]

export function collectionUrl(collection: Collection) {
  return `/contents/${collection.slug}`
}

export function lessonUrl(collection: Collection, slug: string) {
  return `${collectionUrl(collection)}/${slug}`
}

export function lessonsForQuestion(itemId: string) {
  return collections.flatMap(collection => collection.lessons
    .filter(lesson => lesson.questions?.includes(itemId))
    .map(lesson => ({
      href: lessonUrl(collection, lesson.slug),
      label: lesson.name + (lesson.kind === 'attack-diagram' ? 'の図解' : 'の解説'),
    })))
}
