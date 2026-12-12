import { exams, subjectCategories, type Category, type Subject } from '../corpus/catalog'
import type { Attempt } from './store'

export const progressRules = { days: 90, maxPerCategory: 20, minSamples: 3, threshold: 0.4 } as const

// Match the subject and item_group used to select the latest answers in progressData.
const questionGroups = new Map<string, Set<string>>()
for (const exam of exams) {
  for (const item of exam.items) {
    if (item.format !== 'text') continue
    const key = `${exam.subject}/${item.category}`
    if (!questionGroups.has(key)) questionGroups.set(key, new Set())
    questionGroups.get(key)!.add(item.group)
  }
}

export function requiredSamples(available: number) {
  return available < 2 ? null : Math.min(available, progressRules.minSamples)
}

export function summarize(attempts: Attempt[], marks: ReadonlySet<string>, subject: Subject) {
  return Object.entries(subjectCategories[subject]).map(([key, category]) => {
    const remaining = new Set(questionGroups.get(`${subject}/${key}`))
    const available = remaining.size
    const required = requiredSamples(available)
    // Attempts arrive newest first. Count each eligible question only once.
    const evidence: Attempt[] = []
    for (const attempt of attempts) {
      if (attempt.category !== key || !remaining.has(attempt.item_group)) continue
      remaining.delete(attempt.item_group)
      evidence.push(attempt)
    }
    const wrong = evidence.filter(attempt => !attempt.correct).length
    const unsure = evidence.filter(attempt => attempt.correct && attempt.confidence === 'unsure').length
    const sampleSize = evidence.length
    const score = (wrong + 0.5 * unsure) / (sampleSize || 1)
    return {
      key: key as Category, ...category, evidence, wrong, unsure, sampleSize, score: sampleSize ? score : null,
      available, required,
      provisional: required !== null && sampleSize >= required && sampleSize < progressRules.minSamples,
      marked: evidence.filter(attempt => marks.has(attempt.item_group)).length,
      status: required === null ? '判定対象外' : sampleSize < required ? 'データ不足' :
        score >= progressRules.threshold ? '要対策' : '安定',
    }
  })
}
