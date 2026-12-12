import MarkdownIt from 'markdown-it'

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

export function renderAnswer(text: string) {
  return markdown.render(text)
}
