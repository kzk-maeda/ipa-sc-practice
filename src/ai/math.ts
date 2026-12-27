import type { MarkdownIt } from 'markdown-it'
import { renderToString } from 'katex'

const delimiters = new Map([['\\(', '\\)'], ['\\[', '\\]'], ['$$', '$$'], ['$', '$']])

// Parse before Markdown consumes backslashes or treats subscripts as emphasis.
// Code spans and fenced code are already separate tokens.
export function math(markdown: MarkdownIt) {
  markdown.inline.ruler.before('escape', 'math', (state, silent) => {
    const { src, pos, posMax } = state
    if (src[pos] !== '\\' && src[pos] !== '$') return false
    const open = src[pos] === '$' && src[pos + 1] !== '$' ? '$' : src.slice(pos, pos + 2)
    const close = delimiters.get(open)
    if (!close) return false
    const start = pos + open.length
    const display = open === '\\[' || open === '$$'
    if (open === '$' && (src[pos - 1] === '$' || /\s/.test(src[start]))) return false

    for (let end = start; end <= posMax - close.length; end++) {
      if (!display && src[end] === '\n') return false
      if (!src.startsWith(close, end)) {
        if (src[end] === '\\') end++ // escaped delimiter
        continue
      }
      // Keep amounts like "$5 and $10" as text.
      if (open === '$' && (/\s/.test(src[end - 1]) || /[\d$]/.test(src[end + 1]))) return false
      if (end === start) return false
      if (!silent) {
        const token = state.push('math', 'math', 0)
        token.content = src.slice(start, end)
        token.markup = open
        token.block = display
      }
      state.pos = end + close.length
      return true
    }
    return false
  })

  markdown.renderer.rules.math = (tokens, index) => {
    const { content, block, markup } = tokens[index]
    try {
      // Native MathML works with the site's CSP and needs no external fonts or styles.
      const result = renderToString(content, {
        output: 'mathml', displayMode: block, trust: false, strict: 'error',
        throwOnError: true, maxExpand: 200, maxSize: 10,
      })
      return '<span class="' + (block ? 'math-display' : 'math-inline') + '">' + result + '</span>'
    } catch {
      // Leave an unsupported formula readable without losing the rest of the reply.
      return markdown.utils.escapeHtml(markup + content + delimiters.get(markup))
    }
  }
}
