// A domain also matches its subdomains in Bedrock Web Search.
export const sourceDomains = [
  'ipa.go.jp', 'laws.e-gov.go.jp', 'ppc.go.jp', 'meti.go.jp', 'soumu.go.jp', 'digital.go.jp',
  'cyber.go.jp', 'nisc.go.jp', 'jpcert.or.jp', 'jvn.jp', 'cryptrec.go.jp',
  'rfc-editor.org', 'ietf.org', 'iana.org', 'nist.gov', 'cisa.gov',
  'w3.org', 'openid.net', 'oasis-open.org', 'fidoalliance.org', 'owasp.org',
]

export type Source = { url: string; title: string }
export type WebEvidence = { sources: Source[]; calls: number; unavailable?: boolean }

export function sourceUrl(value: string) {
  let url
  try { url = new URL(value) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  return sourceDomains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain)) ? url : null
}

export type Annotation = { type?: string; url?: string; title?: string }
export type ResponseOutput = {
  type?: string; id?: string; status?: string
  content?: { type?: string; annotations?: Annotation[] }[]
}

// Bedrock can report the same source in a streaming event and in the final
// response. Never turn text in a question, a Markdown link or a search query into a source.
export class WebResults {
  private sources = new Map<string, Source>()
  private calls = new Set<string>()

  addAnnotation(annotation?: Annotation) {
    if (annotation?.type !== 'url_citation' || typeof annotation.url !== 'string') return
    const url = sourceUrl(annotation.url)
    if (!url) return
    const title = typeof annotation.title === 'string' ? annotation.title.trim() : ''
    this.sources.set(url.href, { url: url.href, title: title || url.hostname })
  }

  addOutput(item: ResponseOutput) {
    if (item.type === 'web_search_call' && item.id && item.status !== 'failed') this.calls.add(item.id)
    if (item.type !== 'message') return
    for (const block of item.content ?? []) {
      if (block.type === 'output_text') for (const annotation of block.annotations ?? []) this.addAnnotation(annotation)
    }
  }

  result(): WebEvidence {
    // Citations without tool IDs establish at least one call, not one per source.
    return { sources: [...this.sources.values()], calls: this.calls.size || (this.sources.size ? 1 : 0) }
  }
}
