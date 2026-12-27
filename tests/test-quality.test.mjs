import assert from 'node:assert/strict'
import test from 'node:test'
import { compare, inspect, suite } from '../scripts/test-quality.mjs'

const unit = 'tests/study.test.ts'
const browser = 'e2e/viewer.spec.ts'

test('recognizes real tests, assertion helpers and aliases without scanning comments or strings', () => {
  const result = inspect(unit, `
    import { test as scenario } from 'node:test'
    // test.skip('comment')
    scenario('example', () => assert.equal(sample(), "test.only()"))
    scenario('shared', async () => { await checkWords(db) })
    scenario('more', () => { assert.ok(true); assert.equal(read(), 1) })
  `)
  assert.deepEqual(result, { tests: ['example', 'shared', 'more'], errors: [] })
  assert.deepEqual(inspect(browser, "test('chat', async () => await expect(panel).toBeVisible())").errors, [])
})

test('rejects disabled, focused, placeholder and assertion-free cases with a source location', () => {
  for (const code of [
    "test.skip('hidden', run)", "test.describe.only('focused', run)", "test['fixme']('later', run)",
    "test.fail(true)", "test('x', { only: true }, run)", "test('x', { todo: 'later' }, run)",
    "test('x', { skip: condition }, run)", "test('x', t => { t.skip(); assert.ok(value) })",
    "import { test as scenario } from 'node:test'; scenario.only('one', run)",
    "test('missing')", "test('empty', () => {})", "test('smoke', async () => page.goto('/'))",
    "test('trivial', () => assert.ok(true))", "test('same', () => assert.equal(actual, actual))",
    "test('trivial', () => expect(true).toBe(true))", "test('no matcher', () => expect(element))",
    "test('sleep', async () => { await page.waitForTimeout(300); await expect(button).toBeVisible() })",
  ]) {
    assert.match(inspect(browser, '\n' + code).errors.join('\n'), /^e2e\/viewer\.spec\.ts:2 /, code)
  }
})

test('only the local PostgreSQL test may skip when its URL is absent', () => {
  const code = "test('db', { skip: !process.env.PG_TEST_URL }, run)"
  assert.deepEqual(inspect('tests/postgres.test.ts', code).errors, [])
  assert.equal(inspect(unit, code).errors.length, 1)
  assert.equal(inspect('tests/postgres.test.ts', code.replace('!process.env.PG_TEST_URL', 'true')).errors.length, 1)
})

test('compares by runner, preserves moved tests and flags replaced titles independently of totals', () => {
  const before = [{ file: unit, tests: ['a', 'b'] }, { file: browser, tests: ['c'] }]
  const moved = { file: 'tests/new.test.mjs', tests: ['a', 'b'] }
  assert.deepEqual(compare(before, [moved, before[1]]), { errors: [], removed: [] })
  const loss = compare(before, [{ file: unit, tests: ['a', 'b', 'c'] }])
  assert.match(loss.errors[0], /WebKit.*1 to 0/)
  assert.deepEqual(loss.removed, ['WebKit / c'])
  assert.deepEqual(compare(before, [{ file: unit, tests: ['a', 'd'] }, before[1]]),
    { errors: [], removed: ['Node / b'] })
  assert.equal(suite('tests/uncollected.test.js'), undefined)
  assert.equal(suite('tests/nested/uncollected.test.ts'), undefined)
})
