import { usd } from './pricing'
import type { ReviewPlan } from './recommend'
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

function renderPlan(text: string, plan: ReviewPlan) {
  const escape = markdown.utils.escapeHtml
  const { progress, lesson, practice, overview } = plan
  const parts = ['<p>' + escape(text) + '</p>']
  if (progress) {
    parts.push('<p>' + escape(
      progress.label + '（' + plan.day + '時点・直近' + plan.days + '日）' +
      progress.sampleSize + '問中、誤答' + progress.wrong + '問、正解で自信なし' + progress.unsure + '問。' + progress.status,
    ) + '</p>')
  }
  if (lesson && /^\/contents\/[a-z0-9-]+\/[a-z0-9-]+$/.test(lesson.href)) {
    parts.push('<a class="ai-card" href="' + escape(lesson.href) + '"><b>教材を読む</b>' + escape(lesson.label) + '</a>')
  }
  if (practice && /^\/review\/a[12]:\d{4}:[a-z]+:\d+\/practice\?filter=due$/.test(practice.href)) {
    parts.push('<a class="ai-card" href="' + escape(practice.href) + '"><b>解き直す</b>' +
      escape(practice.label + '（' + practice.reason + '）') + '</a>')
  }
  if (/^\/review\?subject=a[12]&filter=due$/.test(overview)) {
    parts.push('<a href="' + escape(overview) + '">今日の復習一覧を見る</a>')
  }
  const cost = plan.missing && !plan.micros ? '費用不明' :
    usd(plan.micros) + (plan.missing ? '（使用量が判明した分のみ）' : '')
  parts.push('<small>' + escape(plan.calls ? '推論' + plan.calls + '回・概算 ' + cost : 'モデルの呼び出しなし') + '</small>')
  return '<div class="ai-plan">' + parts.join('') + '</div>'
}

export function renderAnswer(text: string, web?: WebEvidence, plan?: ReviewPlan) {
  if (plan) return renderPlan(text, plan)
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
