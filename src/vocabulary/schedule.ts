import { createEmptyCard, fsrs, FSRSVersion, type CardInput, type Grade } from 'ts-fsrs'

// One policy for previews and writes. No interval jitter. Timestamps in the
// serialized card are ISO strings, while the indexed deadline is epoch ms.
const scheduler = fsrs({
  request_retention: .90, enable_fuzz: false, enable_short_term: true,
  learning_steps: ['12h', '1d'], relearning_steps: ['12h'],
})
export const algorithm = FSRSVersion + ' / sc-2'
const minimumInterval = 12 * 3_600_000
export const grades = [1, 2, 3, 4] as const
export const ratingNames = { 1: '忘れた', 2: '難しい', 3: '思い出せた', 4: '簡単' } as const
export type { Grade }

export function nextMemory(memory: string | null, now: number, rating: Grade) {
  const card: CardInput = memory ? JSON.parse(memory) : createEmptyCard(now)
  const next = scheduler.next(card, now, rating).card
  // Guard every FSRS state, including cards learned under the old minute steps.
  if (next.due.getTime() < now + minimumInterval) next.due = new Date(now + minimumInterval)
  return { memory: JSON.stringify(next), due: next.due.getTime() }
}

export function intervalLabel(memory: string | null, now: number, rating: Grade) {
  const hours = (nextMemory(memory, now, rating).due - now) / 3_600_000
  return hours % 24 === 0 ? hours / 24 + '日後' : hours + '時間後'
}
