import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { compare, inspect, suite } from './test-quality.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd()
const errors = []
const current = []
for (const dir of ['tests', 'e2e']) {
  for (const name of readdirSync(dir, { recursive: true })) {
    const file = dir + '/' + name.replaceAll('\\', '/')
    if (!/\.(test|spec)\.[cm]?[jt]sx?$/.test(file)) continue
    if (!suite(file)) {
      errors.push(`${file} is not collected by npm test. Use tests/<name>.test.ts or .test.mjs.`)
      continue
    }
    const result = inspect(file, readFileSync(file, 'utf8'))
    errors.push(...result.errors)
    current.push({ file, tests: result.tests })
  }
}

const base = process.argv[2] || process.env.TEST_BASE_REF || (existsSync('.git') && 'HEAD')
if (base) {
  const commit = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}')
  const files = git('ls-tree', '-rz', '--name-only', commit, '--', 'tests', 'e2e').split('\0')
  const before = files.filter(suite).map(file => ({
    file, tests: inspect(file, git('show', commit + ':' + file)).tests,
  }))
  const result = compare(before, current)
  errors.push(...result.errors)
  console.log('Compared test declarations with', commit.slice(0, 12))
  for (const name of result.removed) console.warn('Review removed or renamed test:', name)
} else {
  console.warn('No Git checkout. Checking the current tests without a base revision.')
}
if (errors.length) {
  for (const error of errors) console.error(error)
  process.exitCode = 1
}
