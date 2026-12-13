import assert from 'node:assert/strict'
import test from 'node:test'
import type pg from 'pg'
import { PgDatabase } from '../src/aws/postgres'

test('serialization and deadlock retries release the connection before backing off and replay the whole batch', async t => {
  const calls: string[] = []
  const delays: number[] = []
  const failures = ['40001', '40P01']
  const pool = {
    async connect() {
      calls.push('acquire')
      return {
        async query(sql: string) {
          calls.push(sql)
          if (sql === 'COMMIT' && failures.length) throw Object.assign(new Error('conflict'), { code: failures.shift() })
          return { rows: [] }
        },
        release() { calls.push('release') },
      }
    },
  }
  t.mock.method(globalThis, 'setTimeout', (callback: () => void, delay: number) => {
    calls.push('wait')
    delays.push(delay)
    callback()
  })
  const db = new PgDatabase(pool as unknown as pg.Pool)
  await db.batch([db.prepare('first'), db.prepare('second')])
  const transaction = ['acquire', 'BEGIN ISOLATION LEVEL SERIALIZABLE', 'first', 'second', 'COMMIT']
  const conflict = [...transaction, 'ROLLBACK', 'release', 'wait']
  assert.deepEqual(calls, [...conflict, ...conflict, ...transaction, 'release'])
  assert.ok(delays[0] >= 10 && delays[0] < 20)
  assert.ok(delays[1] >= 20 && delays[1] < 40)
})

test('transaction retries are bounded and unrelated failures propagate on the first attempt', async () => {
  for (const [code, expected] of [['40001', 5], ['23505', 1]] as const) {
    let released = 0
    const failure = Object.assign(new Error('query failed'), { code })
    const db = new PgDatabase({
      async connect() {
        return {
          async query(sql: string) { if (sql === 'write') throw failure },
          release() { released++ },
        }
      },
    } as unknown as pg.Pool)
    await assert.rejects(db.prepare('write').run(), failure)
    assert.equal(released, expected)
  }
})
