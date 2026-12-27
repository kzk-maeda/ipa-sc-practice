import { describe, it } from 'node:test'
import { RuleTester } from 'oxlint/plugins-dev'
import plugin from '../scripts/study-lint.mjs'

RuleTester.describe = describe
RuleTester.it = it
const tester = new RuleTester({ cwd: process.cwd() })

function check(name, allowed, rejected) {
  tester.run('study/' + name, plugin.rules[name], {
    valid: allowed.map(([filename, code]) => ({ filename, code })),
    invalid: rejected.map(([filename, code]) => ({ filename, code, errors: 1 })),
  })
}

check('html', [
  ['public/ai.js', 'answer.innerHTML = renderAnswer(text)'],
  ['public/ai.js', 'answer.textContent = text'],
  ['public/study.js', 'async function load() { template.innerHTML = await response.text() }'],
  ['src/views/ai.tsx', 'const el = <div dangerouslySetInnerHTML={{ __html: renderAnswer(text) }}/>'],
], [
  ['public/ai.js', 'answer.innerHTML = reply.answer'],
  ['public/ai.js', 'answer.innerHTML = other.renderAnswer(text)'],
  ['public/ai.js', 'answer.innerHTML += renderAnswer(text)'],
  ['public/study.js', 'template["innerHTML"] = text'],
  ['public/ai.js', 'answer.insertAdjacentHTML("beforeend", text)'],
  ['src/views/ai.tsx', 'const el = <div dangerouslySetInnerHTML={{ __html: text }}/>'],
])

check('identity', [
  ['src/index.tsx', 'c.set("userId", authenticated)'],
  ['src/routes/study.tsx', 'c.get("userId")'],
], [
  ['src/routes/words.tsx', 'c.set("userId", body.userId)'],
  ['src/routes/study.tsx', 'c.req.query("userId")'],
])

check('storage', [
  ['src/vocabulary/store.ts', 'db.prepare(sql).bind(user)'],
  ['src/routes/study.tsx', 'openSession(c.env.DB, c.get("userId"), id)'],
], [
  ['src/routes/words.tsx', 'c.env.DB.prepare(sql)'],
  ['src/views/words.tsx', 'db["batch"](statements)'],
])

check('inference', [
  ['src/ai/responses.ts', 'config.infer(system, input, limit, signal)'],
  ['src/ai/recommend.ts', 'infer(input, tools, signal, meter.record)'],
  ['src/ai/words.ts', "import { runInference } from './ask'"],
], [
  ['src/routes/study.tsx', "import { explain as run } from '../ai/responses'"],
  ['src/views/ai.tsx', "import { runInference } from '../ai/ask'"],
  ['src/routes/words.tsx', 'env.ERGO_WEB_INFERENCE?.(query)'],
  ['src/ai/recommend.ts', 'infer(input, tools, signal)'],
  ['src/ai/recommend.ts', 'infer(input, tools, signal, other.record)'],
  ['src/ai/words.ts', 'config.infer(query)'],
])

check('network', [
  ['public/ai.js', 'fetch(form.action)'],
  ['src/routes/words.tsx', 'c.env.ASSETS.fetch(c.req.raw)'],
  ['src/routes/booklets.ts', 'fetch(url)'],
  ['src/ai/responses.ts', 'fetch("https://api.openai.com/v1/responses", options)'],
  ['src/aws/web-search.ts', 'fetch(`https://${hostname}${path}`, options)'],
], [
  ['public/ai.js', 'fetch("//outside.example/path")'],
  ['public/study.js', 'fetch(`https://outside.example/${id}`)'],
  ['src/routes/words.tsx', 'globalThis.fetch(url)'],
  ['src/ai/responses.ts', 'fetch("https://outside.example")'],
])
