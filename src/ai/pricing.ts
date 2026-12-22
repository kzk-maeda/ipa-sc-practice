import { presetQuestions } from './config'

type ModelQuote = { baseMicros: number; inputRate: number }
export type Quote = ModelQuote & { fallback?: ModelQuote; webSearchMicros?: number }
// Ohio, USE2-Bedrock-Web-Search, USD 12 per 1,000 tool calls.
export const webSearchMicros = 12_000
export type AiCosts = {
  quote: Quote
  monthly: { total: number; forecast: number } | null
}

// The server prices the full prompt with an empty question. Only the JSON string
// contents change while typing. Unsent text stays in the browser.
const encoder = new TextEncoder()
const contentBytes = (text: string) => encoder.encode(JSON.stringify(text)).length - 2
const presetBytes = Math.max(...Object.values(presetQuestions).map(contentBytes))

export function quoteMicros(quote: Quote, bytes: number) {
  const price = (model: ModelQuote) => model.baseMicros + bytes * model.inputRate
  return Math.ceil(Math.max(price(quote), quote.fallback ? price(quote.fallback) : 0))
}

export function questionMicros(quote: Quote, draft: string, bookletText = '') {
  const text = draft.trim()
  const bytes = text ? contentBytes(text) : presetBytes
  return quoteMicros(quote, bytes + contentBytes(bookletText.trim()))
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 })

export function usd(micros?: number) {
  if (micros === undefined) return '—'
  if (micros > 0 && micros < 100) return '<$0.0001'
  return dollars.format(micros / 1_000_000)
}
