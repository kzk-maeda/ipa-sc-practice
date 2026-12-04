import assert from 'node:assert/strict'
import test from 'node:test'
import pg from 'pg'
import { connectAurora } from '../src/aws/connection'
import { scheduleDailyCleanup } from '../src/aws/retention'

test('Aurora connection acquisition retries startup errors and propagates authorization errors immediately', async t => {
  const pool = new pg.Pool()
  t.after(() => pool.end())
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  const client = {} as pg.PoolClient
  let error = Object.assign(new Error('database system is starting up'), { code: '57P03' })
  const connect = t.mock.method(pool, 'connect', async () => { throw error })
  const pending = connectAurora(pool)
  await Promise.resolve()
  assert.equal(connect.mock.callCount(), 1)
  connect.mock.mockImplementation(async () => client)
  t.mock.timers.tick(5000)
  assert.equal(await pending, client)
  assert.equal(connect.mock.callCount(), 2)

  error = Object.assign(new Error('invalid credentials'), { code: '28P01' })
  connect.mock.mockImplementation(async () => { throw error })
  await assert.rejects(connectAurora(pool), error)
  assert.equal(connect.mock.callCount(), 3)
})

test('retention cleanup runs at 18:00 UTC daily and stays idle between runs and after shutdown', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-12-03T17:59:59Z') })
  const cleanup = t.mock.fn(async () => {})
  const stop = scheduleDailyCleanup(cleanup)
  assert.equal(cleanup.mock.callCount(), 0)
  t.mock.timers.tick(1000)
  assert.equal(cleanup.mock.callCount(), 1)
  t.mock.timers.tick(86_400_000 - 1)
  assert.equal(cleanup.mock.callCount(), 1)
  t.mock.timers.tick(1)
  assert.equal(cleanup.mock.callCount(), 2)
  stop()
  t.mock.timers.tick(86_400_000)
  assert.equal(cleanup.mock.callCount(), 2)
})
