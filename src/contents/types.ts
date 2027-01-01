import type { Subject } from '../corpus/catalog'
import type { AttackDiagram } from './diagram'

export type Quiz = {
  question: string
  options: [string, string]
  answer: 0 | 1
  why: string
}

type Section = { heading: string; text: string }
type Sections = [Section, ...Section[]]

export type Message = {
  route: 'LR' | 'RL' | 'LM' | 'ML' | 'MR' | 'RM'
  label: string
  text: string
}

export type Exchange = {
  participants: [string, string] | [string, string, string]
  messages: [Message, ...Message[]]
}

export type ExampleTable = {
  caption: string
  columns: string[]
  rows: (string | { emphasis: string })[][]
}

type ComparisonOption = {
  label: string
  text: string
  tables: [ExampleTable, ...ExampleTable[]]
}

export type Comparison = {
  title: string
  options: [ComparisonOption, ComparisonOption, ...ComparisonOption[]]
}

type Article = {
  kind: 'article'
  sections: Sections
  exchange?: Exchange
  comparison?: Comparison
}

export type Lesson = {
  slug: string
  name: string
  fullName?: string
  summary: string
  group?: string
  takeaway?: string
  quiz?: Quiz
  sources?: { title: string; url: `https://${string}` }[]
  related?: { collection?: string; slug: string; label: string }[]
  questions?: string[]
  examples?: { paper: string; number: number; section: number; focus: string }[]
} & (Article | (AttackDiagram & { sections?: Sections }))

export type Collection = {
  slug: string
  title: string
  description: string
  subject?: Subject
  lessons: [Lesson, ...Lesson[]]
}
