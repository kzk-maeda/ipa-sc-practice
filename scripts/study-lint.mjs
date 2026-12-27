// Project rules for direct calls and assignments. Runtime checks still enforce
// ownership, output escaping, CSP and the permitted destinations of dynamic URLs.
import { relative, sep } from 'node:path'

function rule(message, visitors) {
  return {
    create(context) {
      const file = relative(context.cwd, context.filename).split(sep).join('/')
      return visitors(file, node => context.report({ node, message }))
    },
  }
}

function member(node) {
  if (node?.type === 'MemberExpression') return node.computed ? node.property.value : node.property.name
}

function call(node) {
  if (node?.type === 'CallExpression') return member(node.callee) ?? node.callee.name
}

function rendered(node) {
  return node?.type === 'CallExpression' && node.callee.name === 'renderAnswer'
}

const html = rule('Use renderAnswer for AI markup or textContent for plain text.', (file, report) => ({
  AssignmentExpression(node) {
    const { left, right } = node
    if (!['innerHTML', 'outerHTML'].includes(member(left))) return
    if (node.operator === '=' && member(left) === 'innerHTML') {
      if (file === 'public/ai.js' && rendered(right)) return
      // Parse the same-origin question response in an inert template.
      if (file === 'public/study.js' && left.object.name === 'template' && right.type === 'AwaitExpression' &&
          call(right.argument) === 'text' && right.argument.callee.object?.name === 'response') return
    }
    report(node)
  },
  JSXAttribute(node) {
    if (node.name.name !== 'dangerouslySetInnerHTML') return
    const fields = node.value?.expression?.properties
    if (file === 'src/views/ai.tsx' && fields?.length === 1 && fields[0].key?.name === '__html' &&
        rendered(fields[0].value)) return
    report(node)
  },
  CallExpression(node) {
    if (member(node.callee) === 'insertAdjacentHTML') report(node)
  },
}))

const identity = rule("Read c.get('userId') from the authentication middleware in src/index.tsx.", (file, report) => ({
  CallExpression(node) {
    if (node.arguments[0]?.value !== 'userId') return
    const method = member(node.callee)
    if (method === 'set' && file !== 'src/index.tsx') report(node)
    if (['query', 'param', 'header'].includes(method) && member(node.callee.object) === 'req') report(node)
  },
}))

const storage = rule('Use a storage function that takes the authenticated user ID.', (file, report) => {
  if (/^src\/(study|vocabulary)\//.test(file) || /^src\/ai\/(store|meter|afternoon|words)\.ts$/.test(file)) return {}
  return {
    CallExpression(node) {
      if (['prepare', 'batch'].includes(member(node.callee))) report(node)
    },
  }
})

const inference = rule('Use the metered AI request flow in src/ai/ask.ts or src/ai/recommend.ts.', (file, report) => ({
  ImportSpecifier(node) {
    // Inspect the imported name even if the local binding is renamed.
    if (node.imported.name === 'explain' && file !== 'src/ai/ask.ts') report(node)
    if (node.imported.name === 'runInference' && file !== 'src/ai/words.ts') report(node)
  },
  CallExpression(node) {
    const name = call(node)
    if (['ERGO_INFERENCE', 'ERGO_WEB_INFERENCE', 'REVIEW_INFERENCE'].includes(name)) report(node)
    if (name === 'infer') {
      if (file === 'src/ai/responses.ts' && node.callee.object?.name === 'config') return
      if (file === 'src/ai/recommend.ts' && member(node.arguments[3]) === 'record' && node.arguments[3].object.name === 'meter') return
      report(node)
    }
    if (member(node.callee) === 'explain' && file !== 'src/ai/ask.ts') report(node)
    if (member(node.callee) === 'runInference' && file !== 'src/ai/words.ts') report(node)
  },
}))

const network = rule('Keep fetch in an approved adapter and browser requests on the same origin.', (file, report) => ({
  CallExpression(node) {
    if (call(node) !== 'fetch') return
    const target = node.callee.object
    // Internal bindings dispatch to the app or an asset without leaving the process.
    if (member(target) === 'ASSETS' || (file === 'src/aws/server.ts' && target?.name === 'app')) return
    const url = node.arguments[0]
    if (file.startsWith('public/')) {
      const prefix = url?.value ?? url?.quasis?.[0].value.cooked
      if (/^\s*([a-z][a-z\d+.-]*:|\/\/)/i.test(prefix)) report(node)
      return
    }
    if (file === 'src/ai/responses.ts' && url?.value === 'https://api.openai.com/v1/responses') return
    if (file === 'src/routes/booklets.ts' && url?.name === 'url') return
    if (file === 'src/aws/web-search.ts' && url?.quasis?.[0].value.cooked === 'https://' &&
        url.quasis.length === 3 && url.quasis[1].value.cooked === '' && url.quasis[2].value.cooked === '' &&
        url.expressions[0]?.name === 'hostname' && url.expressions[1]?.name === 'path') return
    report(node)
  },
}))

export default { meta: { name: 'study' }, rules: { html, identity, storage, inference, network } }
