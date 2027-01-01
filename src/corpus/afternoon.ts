import sources from './afternoon-sources.json'
import { archive } from './afternoon-fields'

export const afternoonPapers = sources.map(source => ({
  ...source,
  year: source.id.slice(0, 4),
  part: source.id.endsWith('-pm1') ? '午後Ⅰ' : source.id.endsWith('-pm2') ? '午後Ⅱ' : '午後',
  cases: archive[source.id].map(({ sections, notes: _notes, ...item }, index) => ({
    ...item, number: index + 1, sections: sections.length,
  })),
}))
export const afternoonYears = [...new Set(afternoonPapers.map(paper => paper.year))]
export const afternoonCount = afternoonPapers.reduce((sum, paper) => sum + paper.cases.length, 0)
export type AfternoonPaper = typeof afternoonPapers[number]
export type AfternoonCase = AfternoonPaper['cases'][number]
export type Material = 'questions' | 'answers' | 'commentary'

export function afternoonUrl(paper: AfternoonPaper, item: AfternoonCase) {
  return `/afternoon/${paper.id}/${item.number}`
}

export function findAfternoon(paperId: string, number: string) {
  const paper = afternoonPapers.find(p => p.id === paperId)
  const item = paper?.cases.find(q => String(q.number) === number)
  return paper && item ? { paper, item } : null
}

export function afternoonPdf(paper: AfternoonPaper, material: Material) {
  const document = paper[material]
  return `/booklets/b:${paper.id}/${document.sha256}`
}

export function afternoonDocument(form: string, version: string) {
  const paper = afternoonPapers.find(p => form === `b:${p.id}`)
  return paper && [paper.questions, paper.answers, paper.commentary].find(doc => doc.sha256 === version)
}
