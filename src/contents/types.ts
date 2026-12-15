import type { Subject } from '../corpus/catalog'
import type { AttackDiagram } from './diagram'

export type Quiz = {
  question: string
  options: [string, string]
  answer: 0 | 1
  why: string
}

type Section = { heading: string; text: string }
type Article = { kind: 'article'; sections: [Section, ...Section[]] }

export type Lesson = {
  slug: string
  name: string
  fullName?: string
  summary: string
  group?: string
  takeaway?: string
  quiz?: Quiz
  sources?: { title: string; url: `https://${string}` }[]
  related?: { slug: string; label: string }[]
  questions?: string[]
} & (Article | AttackDiagram)

export type Collection = {
  slug: string
  title: string
  description: string
  subject?: Subject
  lessons: [Lesson, ...Lesson[]]
}
