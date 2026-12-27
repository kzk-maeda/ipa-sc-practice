import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderAnswer } from '../src/ai/markdown'

test('LaTeX in prose and display equations becomes native MathML before Markdown escaping', () => {
  const html = renderAnswer([
    '**利用率**を \\(\\rho\\)、平均サービス率を \\(\\mu\\) とすると、',
    '\\[',
    'W_q=\\frac{\\rho}{\\mu(1-\\rho)}',
    '\\]',
    'です。',
  ].join('\n'))
  assert.match(html, /<strong>利用率<\/strong>/)
  assert.equal(html.match(/<math /g)?.length, 3)
  assert.match(html, /<math [^>]*display="block"/)
  assert.match(html, /<msub><mi>W<\/mi><mi>q<\/mi><\/msub>/)
  assert.match(html, /<mfrac><mi>ρ<\/mi>/)
  assert.doesNotMatch(html, /<style| style=|<script/)
})

test('dollar notation coexists with Markdown tables, prices and code examples', () => {
  const html = renderAnswer('| 式 | 例 |\n|---|---|\n| $x^2$ | $$\\frac{1}{2}$$ |\n\n金額は $5 と $10。\\$20')
  assert.match(html, /<table>/)
  assert.match(html, /<msup>/)
  assert.match(html, /<mfrac>/)
  assert.match(html, /金額は \$5 と \$10。\$20/)
  const code = renderAnswer('`\\(a\\)` と `$z$`\n\n```tex\n\\[x\\]\n```')
  assert.match(code, /<code>\\\(a\\\)<\/code>/)
  assert.doesNotMatch(code, /<math /)
})

test('incomplete or invalid math cannot inject markup, links or images or break later equations', () => {
  assert.doesNotMatch(renderAnswer('途中です \\[\\frac{1}'), /<math /)
  const html = renderAnswer([
    '\\(\\unknown{<script>}\\) **次の式** \\(x\\)',
    '\\[\\href{https://example.org}{link}\\]',
    '\\(\\includegraphics{https://example.org/a.png}\\)',
    '\\(\\htmlStyle{color:red}{unsafe}\\)',
    '\\(\\def\\a{\\a}\\a\\)',
  ].join('\n'))
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /<strong>次の式<\/strong>/)
  assert.match(html, /<mi>x<\/mi>/)
  assert.doesNotMatch(html, /<script|<a\b|<img|<mglyph| href=| src=| style=/i)
})
