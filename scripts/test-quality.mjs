import ts from 'typescript'

export function suite(file) {
  if (/^tests\/[^/]+\.test\.(ts|mjs)$/.test(file)) return 'Node'
  if (/^e2e\/.+\.(test|spec)\.[cm]?[jt]sx?$/.test(file)) return 'WebKit'
}

// Inspect syntax without executing test code (including code from the base revision).
export function inspect(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const tests = []
  const errors = []
  const names = new Set(['test', 'it'])
  const suites = new Set(['describe', 'suite'])
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !['node:test', '@playwright/test'].includes(statement.moduleSpecifier.text)) continue
    const clause = statement.importClause
    if (clause?.name) names.add(clause.name.text)
    const bindings = clause?.namedBindings
    if (!bindings || !ts.isNamedImports(bindings)) continue
    for (const item of bindings.elements) {
      const imported = (item.propertyName ?? item.name).text
      if (names.has(imported)) names.add(item.name.text)
      if (suites.has(imported)) suites.add(item.name.text)
    }
  }

  function error(node, message) {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart())
    errors.push(`${file}:${line + 1} ${message}`)
  }

  function member(expr) {
    if (ts.isPropertyAccessExpression(expr)) return expr.name.text
    if (ts.isElementAccessExpression(expr)) return expr.argumentExpression.text
  }

  function visit(node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression
      const method = member(callee)
      const owner = callee.expression
      const testAPI = owner && (names.has(owner.text) || suites.has(owner.text) || member(owner) === 'describe')
      if (['skip', 'todo', 'runOnly', 'fixme'].includes(method) ||
          (testAPI && ['only', 'fail', 'failIf'].includes(method))) {
        error(node, `Remove .${method}() and run the full suite.`)
      }
      if (method === 'waitForTimeout' && suite(file) === 'WebKit') {
        error(node, 'Wait for a visible state or response instead of sleeping.')
      }
      const isTest = ts.isIdentifier(callee) && names.has(callee.text)
      if (isTest || suites.has(callee.text) || (testAPI && method === 'describe')) {
        for (const arg of node.arguments) {
          if (!ts.isObjectLiteralExpression(arg)) continue
          for (const option of arg.properties) {
            const key = option.name?.text
            if (!['skip', 'only', 'todo'].includes(key) || option.initializer?.kind === ts.SyntaxKind.FalseKeyword) continue
            // Local PostgreSQL is optional. In CI the test file fails immediately if the URL is missing.
            if (file === 'tests/postgres.test.ts' && key === 'skip' &&
                option.initializer?.getText() === '!process.env.PG_TEST_URL') continue
            error(option, `Remove the ${key} option.`)
          }
        }
      }
      if (isTest) {
        const title = node.arguments[0]
        tests.push(title && ts.isStringLiteralLike(title) ? title.text : '(dynamic)')
        const callback = node.arguments.at(-1)
        if (!callback || ts.isStringLiteralLike(callback) || ts.isObjectLiteralExpression(callback)) {
          error(node, 'Supply an executable test body.')
        } else if (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) {
          if (!hasCheck(callback.body)) error(node, 'Check observable behavior with assert, expect, or a named assertion helper.')
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return { tests, errors }
}

// Shared checks such as checkWords(db) exercise both SQLite and PostgreSQL.
function hasCheck(node) {
  if (ts.isCallExpression(node)) {
    const fn = node.expression
    const [actual, expected] = node.arguments
    if (ts.isPropertyAccessExpression(fn) && fn.expression.getText() === 'assert') {
      if (fn.name.text === 'ok' && actual?.kind === ts.SyntaxKind.TrueKeyword) return false
      if (/^(deep|strict|deepStrict)?equal$/i.test(fn.name.text) && actual && expected &&
          actual.getText() === expected.getText()) return false
      return true
    }
    if (ts.isIdentifier(fn)) {
      if (fn.text === 'assert') return actual?.kind !== ts.SyntaxKind.TrueKeyword
      if (fn.text === 'expect') return ts.isPropertyAccessExpression(node.parent) &&
        actual?.kind !== ts.SyntaxKind.TrueKeyword && actual?.kind !== ts.SyntaxKind.FalseKeyword
      if (/^(assert|expect|check|verify)[A-Z]/.test(fn.text)) return true
    }
  }
  return ts.forEachChild(node, child => hasCheck(child) || undefined)
}

export function compare(before, after) {
  const errors = []
  const removed = []
  for (const runner of ['Node', 'WebKit']) {
    const titles = entries => entries.filter(entry => suite(entry.file) === runner).flatMap(entry => entry.tests)
    const previous = titles(before)
    const current = titles(after)
    if (current.length < previous.length) {
      errors.push(`${runner} test declarations decreased from ${previous.length} to ${current.length}. Restore the lost coverage.`)
    }
    // A file move retains the title. A replacement deserves review even when totals match.
    for (const name of previous) {
      const index = current.indexOf(name)
      if (index < 0) removed.push(runner + ' / ' + name)
      else current.splice(index, 1)
    }
  }
  return { errors, removed }
}
