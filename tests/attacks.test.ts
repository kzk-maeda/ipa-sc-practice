import assert from 'node:assert/strict'
import test from 'node:test'
import { lessons } from '../src/corpus/attacks'
import { app } from '../src/index'

const local = { APP_ENV: 'local' }

test('each attack has a reachable, self-contained lesson and matching defense steps', async () => {
  const entry = await app.request('/attacks', {}, local)
  assert.equal(entry.headers.get('Location'), '/attacks/phishing')
  assert.equal(lessons.length, 10)
  assert.equal(new Set(lessons.map(item => item.slug)).size, lessons.length)
  for (const item of lessons) {
    const path = '/attacks/' + item.slug
    const res = await app.request(path, {}, local)
    assert.equal(res.status, 200)
    const html = await res.text()
    assert.match(html, /href="\/attacks.css"/)
    assert.match(html, /src="\/attacks.js"/)
    assert.ok(html.includes(`<h1>${item.name}`))
    assert.ok(html.includes(item.quiz.options[item.quiz.answer]))
    assert.equal((html.match(/data-frame="attack"/g) ?? []).length, 4)
    assert.equal((html.match(/data-frame="defense"/g) ?? []).length, 4)
    assert.equal((html.match(/class="attack-scene"/g) ?? []).length, 8)
    for (const frame of [...item.attack, ...item.defense]) {
      assert.ok(html.includes(frame.text))
      if (frame.signal === 'stop') assert.equal(frame.route.length, 2)
    }
    assert.doesNotMatch(html, /https?:\/\/|<form|<iframe|<script[^>]*>[^<]+</)
  }
  assert.equal((await app.request('/attacks/unknown', {}, local)).status, 404)
})

test('the illustrations and player keep the same Access and CSP restrictions as the study pages', async () => {
  const hostname = 'practice-staging.example.com'
  const cloud = { APP_ENV: 'aws', APP_HOSTNAME: hostname, CF_ACCESS_ISSUER: 'https://practice.cloudflareaccess.com', CF_ACCESS_AUD: 'a'.repeat(64) }
  for (const path of ['/attacks', '/attacks/xss', '/attacks.css', '/attacks.js']) {
    const response = await app.request('https://' + hostname + path, {}, cloud)
    assert.equal(response.status, 403)
    assert.match(response.headers.get('Content-Security-Policy') ?? '', /script-src 'self';/)
  }
})
