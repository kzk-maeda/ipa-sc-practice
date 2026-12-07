import papers from './afternoon-sources.json'

export const afternoonPapers = papers
export type AfternoonPaper = typeof papers[number]
export type AfternoonCase = AfternoonPaper['cases'][number]
export type Material = 'questions' | 'answers' | 'commentary'

export function afternoonUrl(paper: AfternoonPaper, item: AfternoonCase) {
  return `/afternoon/${paper.id}/${item.number}`
}

export function findAfternoon(paperId: string, number: string) {
  const paper = papers.find(p => p.id === paperId)
  const item = paper?.cases.find(q => String(q.number) === number)
  return paper && item ? { paper, item } : null
}

export function afternoonPdf(paper: AfternoonPaper, material: Material) {
  const document = paper[material]
  return `/booklets/b:${paper.id}/${document.sha256}`
}

export function afternoonDocument(form: string, version: string) {
  const paper = papers.find(p => form === `b:${p.id}`)
  return paper && [paper.questions, paper.answers, paper.commentary].find(doc => doc.sha256 === version)
}
