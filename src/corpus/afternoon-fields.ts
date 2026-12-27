import year2017 from './afternoon/2017'
import year2018 from './afternoon/2018'
import year2019 from './afternoon/2019'
import year2020 from './afternoon/2020'
import year2021 from './afternoon/2021'
import year2022 from './afternoon/2022'
import spring2023 from './afternoon/2023-spring'
import autumn2023 from './afternoon/2023-autumn'
import year2024 from './afternoon/2024'
import year2025 from './afternoon/2025'
import type { AnswerSection, Archive } from './afternoon/schema'

export type { AnswerField, AnswerSection } from './afternoon/schema'

// IDの中で大問・設問は公式資料の順番を維持する。解答例の要点はサーバ側の添削にのみ使う。
export const archive: Archive = {
  ...year2025, ...year2024, ...autumn2023, ...spring2023, ...year2022,
  ...year2021, ...year2020, ...year2019, ...year2018, ...year2017,
}

export function sectionsFor(paper: string, number: number): AnswerSection[] {
  return archive[paper][number - 1].sections
}
