// ID は年度・期と問番号の中で固定。表示順や文言を変えても保存済み答案のキーを変えない。
export type AnswerField = {
  id: string
  label: string
  page: number
  kind: 'short' | 'written' | 'single' | 'multiple'
  options?: string[]
  limit?: number
  unordered?: string
  cell?: { row: string; column: string }
}
export type AnswerSection = { number: number; fields: AnswerField[] }

type Slot = Omit<AnswerField, 'page'> & { page?: number }
export function section(number: number, page: number, ...slots: Slot[]): AnswerSection {
  return { number, fields: slots.map(slot => ({ page, ...slot, id: 's' + number + '-' + slot.id })) }
}
export function written(id: string, label: string, limit?: number): Slot {
  return { id, label, kind: 'written', limit }
}
export function short(id: string, label: string, limit?: number): Slot {
  return { id, label, kind: 'short', limit }
}
export function choice(id: string, label: string, options: string[]): Slot {
  return { id, label, kind: 'single', options }
}
export function blanks(symbols: string, options: string[], part?: number): Slot[] {
  return [...symbols].map(symbol => choice(part ? part + '-' + symbol : symbol,
    part ? '（' + part + '）' + symbol : symbol, options))
}

// ページは表紙・正誤表を含むPDFの先頭を1とする。設問・要約は同じ順で記載。
export type Archive = Record<string, {
  title: string
  page: number
  answerPage: number
  commentaryPage: number
  guidance?: string
  sections: AnswerSection[]
  notes: string[]
}[]>
