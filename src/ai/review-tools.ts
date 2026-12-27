import { lessonsForQuestion } from '../contents/catalog'
import { categories, getItemById, subjects, type ExamForm, type Item } from '../corpus/catalog'
import type { Database } from '../database'
import { progressRules, summarize } from '../study/progress'
import { due, reviewDay, reviewItems } from '../study/review'
import { progressData } from '../study/store'

type Evidence = {
  label: string
  sampleSize: number
  wrong: number
  unsure: number
  status: string
}
type Card = { label: string; href: string }
export type ReviewSelection = { practice: string; lesson: string; advice: string }
export type Recommendation = {
  day: string
  days: number
  progress?: Evidence
  practice?: Card & { reason: string }
  lesson?: Card
  overview: string
  fallback: boolean
}

// Build a bounded snapshot once. Only the three projections below are visible to
// the model. In particular, no tool takes a user/session ID, raw SQL or a URL.
export async function studyTools(db: Database, userId: string, exam: ExamForm, item: Item, now: number) {
  const subject = exam.subject
  const day = reviewDay(now)
  const [data, rows] = await Promise.all([progressData(db, userId, subject), reviewItems(db, userId, subject)])
  const category = item.format === 'text' ? item.category : undefined
  const progress = summarize(data.evidence, data.marks, subject)
    .filter(s => s.sampleSize || s.key === category)
    .map(({ key, label, sampleSize, wrong, unsure, status, provisional }) => ({
      key, label, sampleSize, wrong, unsure, status: provisional ? status + '（暫定）' : status,
    }))
  const candidates = rows.flatMap(row => {
    if (row.item_group === item.group || !due(row, day)) return []
    const entry = getItemById(row.item_id)
    if (!entry || entry.form.subject !== subject) return []
    const other = entry.item
    const title = other.format === 'text' ? other.title : '公式冊子'
    const label = `${entry.form.year}年${entry.form.period} 問${other.number}　${title}`
    const reason = row.next_day ? '復習日 ' + row.next_day :
      !row.correct ? '前回の誤答' : row.confidence === 'unsure' ? '自信なし' : '要復習'
    return [{ itemId: other.id, label, reason, category: other.format === 'text' ? other.category : undefined }]
  }).sort((a, b) => Number(category !== undefined && b.category === category) -
    Number(category !== undefined && a.category === category)).slice(0, 8)

  const lessons = new Map<string, { label: string; summary: string; matches: string[] }>()
  for (const id of [item.id, ...candidates.map(c => c.itemId)]) {
    for (const { href, label, summary } of lessonsForQuestion(id)) {
      const lesson = lessons.get(href) ?? { label, summary, matches: [] }
      lesson.matches.push(id)
      lessons.set(href, lesson)
    }
  }
  const materials = Array.from(lessons, ([href, data]) => ({ href, ...data }))
  const questions = candidates.map((c, i) => ({
    id: 'Q' + (i + 1), title: c.label, reason: c.reason, field: c.category && categories[c.category].label,
  }))
  const readings = materials.map((l, i) => ({
    id: 'L' + (i + 1), title: l.label, summary: l.summary,
    current: l.matches.includes(item.id),
    related: questions.filter((_, j) => l.matches.includes(candidates[j].itemId)).map(q => q.id),
  }))
  const seen = new Set<string>()
  const tools = {
    getProgress() {
      seen.add('progress')
      return { days: progressRules.days, fields: progress.map(({ key: _key, ...fields }) => fields) }
    },
    listReviewItems() {
      seen.add('questions')
      return questions
    },
    findLessons() {
      seen.add('lessons')
      return readings
    },
  }

  function resolve(pick?: ReviewSelection): Recommendation {
    const q = questions.findIndex(q => q.id === pick?.practice)
    const l = readings.findIndex(l => l.id === pick?.lesson)
    const valid = !!pick && seen.has('progress') &&
      (pick.practice ? seen.has('questions') && q >= 0 : !questions.length) &&
      (pick.lesson ? seen.has('lessons') && l >= 0 &&
        (readings[l].current || readings[l].related.includes(pick.practice)) : true)
    const next = candidates[valid ? q : 0]
    const lesson = valid && l >= 0 ? materials[l] :
      materials.find(m => m.matches.includes(item.id) || (next && m.matches.includes(next.itemId)))
    const stats = progress.find(p => p.key === category)
    return {
      day, days: progressRules.days, fallback: !valid,
      progress: stats && { label: stats.label, sampleSize: stats.sampleSize, wrong: stats.wrong, unsure: stats.unsure, status: stats.status },
      practice: next && { label: next.label, href: `/review/${next.itemId}/practice?filter=due`, reason: next.reason },
      lesson: lesson && { label: lesson.label, href: lesson.href },
      overview: `/review?subject=${subjects[subject].slug}&filter=due`,
    }
  }
  return { tools, resolve, hasCandidates: !!(questions.length || readings.length) }
}

export type StudyTools = Awaited<ReturnType<typeof studyTools>>['tools']
