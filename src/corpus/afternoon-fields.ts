import autumn2023 from './afternoon/2023-autumn'
import year2024 from './afternoon/2024'
import year2025 from './afternoon/2025'
import type { AnswerSection, Archive } from './afternoon/schema'

export type { AnswerField, AnswerSection } from './afternoon/schema'

// IDの中で大問・設問は公式資料の順番を維持する。解答例の要点はサーバ側の添削にのみ使う。
export const archive: Archive = { ...year2025, ...year2024, ...autumn2023 }

export function sectionsFor(paper: string, number: number): AnswerSection[] {
  return archive[paper][number - 1].sections
}
