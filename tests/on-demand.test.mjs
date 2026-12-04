import assert from 'node:assert/strict'
import test from 'node:test'
import { activityTag, reconcile } from '../infra/aws/on-demand/activity.mjs'
import worker from '../infra/aws/on-demand/worker.mjs'

test('visits wake once, heartbeats renew the hour, expired visits cannot restart a task', async () => {
  const hour = 3600000
  const service = { desiredCount: 0, tags: [] }
  const changes = []
  async function event(kind, sent, now = sent) {
    await reconcile(kind, sent, now, service, count => {
      changes.push(count)
      service.desiredCount = count
    }, time => { service.tags = [{ key: activityTag, value: String(time) }] })
  }
  await event('visit', hour)
  await event('visit', hour)
  await event('visit', hour * 1.5)
  await event('tick', hour * 2)
  assert.deepEqual(changes, [1])
  await event('tick', hour * 2.5)
  await event('visit', hour, hour * 3)
  assert.deepEqual(changes, [1, 0])
  await event('visit', hour * 3)
  assert.deepEqual(changes, [1, 0, 1])
})

const env = { HOSTNAME: 'study.example.org', WAKE_URL: 'https://wake.example.org/' }
const endpoint = 'https://study.example.org/exams?q=3'
test('cold browser navigation retries the current URL; answer POST is forwarded only once', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (req, options) => {
    calls.push(typeof req === 'string' ? req : req.method)
    if (req === env.WAKE_URL) {
      assert.equal(options.headers['Cf-Access-Jwt-Assertion'], 'token')
      return new Response(null, { status: 204 })
    }
    return new Response(null, { status: 530 })
  })
  for (const method of ['GET', 'POST']) {
    const response = await worker.fetch(new Request(endpoint, {
      method, headers: { Accept: 'text/html', 'Cf-Access-Jwt-Assertion': 'token' },
    }), env)
    assert.equal(response.status, 503)
    assert.equal((await response.text()).includes('http-equiv="refresh"'), method === 'GET')
  }
  assert.deepEqual(calls, [env.WAKE_URL, 'GET', env.WAKE_URL, 'POST'])
})

test('missing Access assertion and cross-origin heartbeats never wake ECS', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected fetch') })
  assert.equal((await worker.fetch(new Request(endpoint), env)).status, 403)
  const req = new Request('https://study.example.org/__fargate/heartbeat', {
    method: 'POST', headers: { Origin: 'https://other.example.org', 'Cf-Access-Jwt-Assertion': 'token' },
  })
  assert.equal((await worker.fetch(req, env)).status, 403)
  assert.equal(fetch.mock.callCount(), 0)
})
