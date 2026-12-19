import assert from 'node:assert/strict'
import test from 'node:test'
import { attacks } from '../src/contents/attacks'
import { app } from '../src/index'

const local = { APP_ENV: 'local' }

test('each attack has a reachable, self-contained lesson and matching defense steps', async () => {
  const entry = await app.request('/attacks', {}, local)
  assert.equal(entry.headers.get('Location'), '/contents/attacks/phishing')
  const { lessons } = attacks
  for (const slug of [
    'phishing', 'credential-stuffing', 'sql-injection', 'xss', 'csrf', 'mitm',
    'dns-poisoning', 'ddos', 'ransomware', 'supply-chain',
  ]) {
    const item = lessons.find(lesson => lesson.slug === slug)
    assert.ok(item, slug)
    assert.equal(item.kind, 'attack-diagram')
    assert.ok(item.quiz)
    assert.ok(item.sections?.length)
    const path = '/contents/attacks/' + item.slug
    const legacy = await app.request('/attacks/' + item.slug, {}, local)
    assert.equal(legacy.status, 302)
    assert.equal(legacy.headers.get('Location'), path)
    const res = await app.request(path, {}, local)
    assert.equal(res.status, 200)
    const html = await res.text()
    assert.match(html, /href="\/attacks.css"/)
    assert.match(html, /src="\/attacks.js"/)
    assert.ok(html.includes(`<h1>${item.name}`))
    assert.ok(html.includes(item.quiz.options[item.quiz.answer]))
    assert.ok(html.includes('技術解説'))
    for (const section of item.sections) {
      assert.ok(html.includes(section.heading))
      assert.ok(html.includes(section.text))
    }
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

test('the learning contents and assets keep the same Access and CSP restrictions as the study pages', async () => {
  const hostname = 'practice-staging.example.com'
  const cloud = { APP_ENV: 'aws', APP_HOSTNAME: hostname, CF_ACCESS_ISSUER: 'https://practice.cloudflareaccess.com', CF_ACCESS_AUD: 'a'.repeat(64) }
  for (const path of [
    '/contents', '/contents/attacks', '/contents/attacks/xss', '/contents/law/personal-data', '/contents.css', '/quiz.js',
    '/attacks', '/attacks/xss', '/attacks.css', '/attacks.js',
  ]) {
    const response = await app.request('https://' + hostname + path, {}, cloud)
    assert.equal(response.status, 403)
    assert.match(response.headers.get('Content-Security-Policy') ?? '', /script-src 'self';/)
  }
})
