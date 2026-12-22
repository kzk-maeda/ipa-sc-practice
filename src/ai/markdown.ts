import MarkdownIt from 'markdown-it'
import { sourceUrl, type WebEvidence } from './web'

// Answers are untrusted. Keep HTML escaped and never load media or navigate from model output.
const markdown = new MarkdownIt({ html: false, breaks: true })
markdown.disable(['image', 'link', 'autolink', 'reference'])

const rules = markdown.renderer.rules
rules.table_open = () => '<div class="ai-table" tabindex="0" role="region" aria-label="解説の表"><table>\n'
rules.table_close = () => '</table></div>\n'

// The app's Content Security Policy disallows markdown-it's inline alignment styles.
for (const rule of ['th_open', 'td_open']) {
  rules[rule] = (tokens, index, options, _env, renderer) => {
    const cell = tokens[index]
    const style = cell.attrGet('style')
    if (typeof style === 'string') cell.attrs = [['class', style.replace('text-align:', 'align-')]]
    return renderer.renderToken(tokens, index, options)
  }
}

export function renderAnswer(text: string, web?: WebEvidence) {
  if (!web) return markdown.render(text)
  if (web.unavailable) return markdown.render(text) + '<div class="ai-sources">Web検索を利用できなかったため、検索なしで回答しました。</div>'
  const escape = markdown.utils.escapeHtml
  const links = []
  for (const source of web.sources) {
    const url = sourceUrl(source.url)
    if (!url) continue
    // Some models repeat citations in the text as Markdown. Only link the actual
    // annotation, and leave all ordinary Markdown links disabled.
    const number = links.length + 1
    const marker = `[${number}]`
    const link = `[${url.hostname}](${source.url})`
    text = text.replaceAll(`(${link})`, marker).replaceAll(link, marker)
    const host = source.title === url.hostname ? '' : `（${escape(url.hostname)}）`
    links.push(`<li><a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${escape(source.title)}</a>${host}</li>`)
  }
  const sources = links.length ? `<strong>Web出典</strong><ol>${links.join('')}</ol>` :
    web.calls ? '検索しましたが、参照できる出典はありません。' : 'Web出典なし'
  return markdown.render(text) + `<div class="ai-sources">${sources}</div>`
}
