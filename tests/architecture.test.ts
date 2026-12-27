import assert from 'node:assert/strict'
import { isBuiltin } from 'node:module'
import test from 'node:test'
import { build } from 'esbuild'

type Graph = Record<string, { imports: { path: string; kind: string }[] }>

// Check resolved runtime edges, including re-exports. esbuild erases type-only imports.
function violations(graph: Graph) {
  const files = Object.keys(graph)
  const errors: string[] = []
  function check(roots: string[], label: string, forbidden: (path: string) => boolean, eagerOnly = false) {
    const visited = new Set<string>()
    function visit(path: string, chain: string[]) {
      if (forbidden(path)) {
        errors.push(label + ': ' + [...chain, path].join(' -> '))
        return
      }
      if (visited.has(path)) return
      visited.add(path)
      for (const edge of graph[path]?.imports ?? []) {
        if (eagerOnly && edge.kind === 'dynamic-import') continue
        visit(edge.path, [...chain, path])
      }
    }
    for (const root of roots) visit(root, [])
  }

  const shared = files.filter(file => file.startsWith('src/') && !file.startsWith('src/aws/'))
  const serverOnly = (path: string) => isBuiltin(path) ||
    /^(src\/aws\/|@aws-sdk\/|@smithy\/|@strands-agents\/|pg(\/|$))/.test(path)
  check(shared, 'Keep Node and AWS in src/aws', serverOnly)
  const domain = files.filter(file => /^src\/(ai|study|vocabulary|corpus|contents)\//.test(file))
  const presentation = (path: string) => /^src\/((views|routes)\/|index\.tsx$)/.test(path)
  check(domain, 'Domain imports presentation', presentation)

  const browser = files.filter(file => file.startsWith('public/'))
  browser.push('src/ai/markdown.ts', 'src/ai/pricing.ts', 'src/vocabulary/catalog.ts')
  check(browser, 'Server code in browser', path => presentation(path) || serverOnly(path) ||
    /^src\/(auth\/|database\.ts$|.*\/store\.ts$)/.test(path))
  check(['public/study.js', 'public/ai.js', 'public/chat-window.js'], 'Study startup requires optional renderer', path =>
    /^(\/vendor\/(markdown\.js|pdfjs\/)|(public)?\/booklet\.js|src\/ai\/(markdown|math)\.ts|markdown-it|katex|pdfjs-dist)/.test(path), true)

  const done = new Set<string>()
  function checkCycles(file: string, stack: string[]) {
    if (done.has(file)) return
    if (stack.includes(file)) {
      errors.push('Cycle: ' + [...stack.slice(stack.indexOf(file)), file].join(' -> '))
      return
    }
    for (const { path } of graph[file]?.imports ?? []) checkCycles(path, [...stack, file])
    done.add(file)
  }
  for (const file of files) checkCycles(file, [])
  return errors
}

test('runtime dependencies respect platform and UI boundaries and have no cycles', async () => {
  const { metafile } = await build({
    entryPoints: ['src/**/*.ts', 'src/**/*.tsx', 'public/*.js'],
    platform: 'neutral', format: 'esm', bundle: true, packages: 'external',
    external: ['/vendor/*', '/booklet*.js'],
    metafile: true, write: false, outdir: 'dist',
  })
  assert.deepEqual(violations(metafile.inputs), [])
})

test('architecture checks report the dependency path and allow lazy renderers', () => {
  const imports = (...paths: string[]) => ({ imports: paths.map(path => ({ path, kind: 'import-statement' })) })
  assert.deepEqual(violations({
    'public/study.js': imports('public/ai.js'),
    'public/ai.js': { imports: [{ path: '/vendor/markdown.js', kind: 'dynamic-import' }] },
    'src/aws/server.ts': imports('pg', 'src/index.tsx'),
  }), [])
  const errors = violations({
    'src/ai/ask.ts': imports('src/helper.ts'),
    'src/helper.ts': imports('src/views/ai.tsx', 'pg'),
    'public/study.js': { imports: [{ path: 'public/ai.js', kind: 'dynamic-import' }] },
    'public/ai.js': imports('/vendor/markdown.js', 'src/auth/access.ts'),
    'a.ts': imports('b.ts'),
    'b.ts': imports('a.ts'),
  })
  assert.deepEqual(errors, [
    'Keep Node and AWS in src/aws: src/ai/ask.ts -> src/helper.ts -> pg',
    'Domain imports presentation: src/ai/ask.ts -> src/helper.ts -> src/views/ai.tsx',
    'Server code in browser: public/study.js -> public/ai.js -> src/auth/access.ts',
    'Study startup requires optional renderer: public/ai.js -> /vendor/markdown.js',
    'Cycle: a.ts -> b.ts -> a.ts',
  ])
})
