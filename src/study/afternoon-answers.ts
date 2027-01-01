import type { AnswerSection } from '../corpus/afternoon-fields'

// Old drafts contain one string per section. Keep that representation (and its
// feedback hash) until the learner actually fills in an individual slot.
export type Sheet = { legacy: string[]; fields: Record<string, string> }
export type Answers = string[] | Sheet
export const defaultLimit = 350

export function asSheet(answers: Answers): Sheet {
  return Array.isArray(answers) ? { legacy: answers, fields: {} } : answers
}

function text(value: unknown) {
  return typeof value === 'string' && !value.includes('\0') ? value.replace(/\r\n?/g, '\n').trim() : null
}

export function readAnswers(data: Record<string, unknown>, sections: AnswerSection[]): { answers: Answers } | { error: string } {
  const legacy: string[] = []
  const fields: Record<string, string> = {}
  const names = new Set<string>()
  if (data.format !== undefined && data.format !== 'fields-v1') return { error: '答案の形式を確認してください。' }
  for (const section of sections) {
    const value = text(data['answer' + section.number])
    if (value === null || value.length > defaultLimit) return { error: '設問' + section.number + 'の旧答案を確認してください。' }
    legacy.push(value)
    if (!data.format) continue
    for (const field of section.fields) {
      const raw = data[field.id]
      names.add(field.id)
      const error = '設問' + section.number + ' ' + field.label + 'の入力内容を確認してください。'
      if (field.options) {
        const values = raw === undefined || raw === '' ? [] : Array.isArray(raw) ? raw : [raw]
        if (field.kind !== 'multiple' && values.length > 1) return { error }
        // Canonical order for multiple selections and identical retries.
        const selected = field.options.filter(option => values.includes(option))
        if (selected.length !== values.length) return { error }
        if (selected.length) fields[field.id] = selected.join('、')
      } else {
        const answer = text(raw)
        if (answer === null || [...answer].length > (field.limit ?? defaultLimit) ||
            (field.kind === 'short' && answer.includes('\n'))) return { error }
        if (answer) fields[field.id] = answer
      }
    }
  }
  if (Object.keys(data).some(key => /^s\d+-/.test(key) && !names.has(key))) {
    return { error: '解答欄が変更されました。画面を開き直してください。' }
  }
  if (Object.keys(fields).length) return { answers: { legacy, fields } }
  if (legacy.some(Boolean)) return { answers: legacy }
  return { error: '答案を少なくとも1か所に入力してください。' }
}

// Preserve the section-based history export while identifying each sub-answer.
export function sectionAnswers(answers: Answers, sections: AnswerSection[]) {
  if (Array.isArray(answers)) return answers
  return sections.map(({ number, fields }) => {
    const old = answers.legacy[number - 1]
    const lines = old ? ['旧答案　' + old] : []
    for (const field of fields) {
      const value = answers.fields[field.id]
      if (value) lines.push(field.label + '　' + value)
    }
    return lines.join('\n')
  })
}
