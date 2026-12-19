import assert from 'node:assert/strict'
import test from 'node:test'
import { collections, collectionUrl, lessonUrl, lessonsForQuestion } from '../src/contents/catalog'
import type { Collection } from '../src/contents/types'
import { getItemById } from '../src/corpus/catalog'
import { app } from '../src/index'
import { LessonPage } from '../src/views/contents'

const local = { APP_ENV: 'local' }
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

test('each collection and lesson has a unique address and all references resolve', async () => {
  const index = await (await app.request('/contents', {}, local)).text()
  assert.ok(index.includes('href="/contents.css"'))
  assert.match(index, /href="\/contents" aria-current="page">コンテンツ</)
  assert.equal(new Set(collections.map(c => c.slug)).size, collections.length)
  for (const collection of collections) {
    assert.match(collection.slug, slug)
    const path = collectionUrl(collection)
    assert.ok(index.includes(`href="${path}"`))
    const filtered = await (await app.request(path, {}, local)).text()
    assert.ok(filtered.includes(`href="${path}" aria-current="page"`))
    const slugs = new Set(collection.lessons.map(lesson => lesson.slug))
    assert.equal(slugs.size, collection.lessons.length)
    for (const lesson of collection.lessons) {
      assert.match(lesson.slug, slug)
      const url = lessonUrl(collection, lesson.slug)
      assert.ok(index.includes(`href="${url}"`))
      assert.ok(filtered.includes(`href="${url}"`))
      const res = await app.request(url, {}, local)
      assert.equal(res.status, 200)
      const html = await res.text()
      assert.ok(html.includes('href="/contents.css"'))
      assert.ok(html.includes(`href="${url}" aria-current="page"`))
      for (const link of lesson.related ?? []) {
        const target = collections.find(item => item.slug === (link.collection ?? collection.slug))
        assert.ok(target, link.collection)
        assert.ok(target.lessons.some(item => item.slug === link.slug), link.slug)
        assert.ok(html.includes(`href="/contents/${target.slug}/${link.slug}"`))
      }
      for (const question of lesson.questions ?? []) {
        assert.ok(getItemById(question), question)
        assert.ok(lessonsForQuestion(question).some(item => item.href === url))
      }
      if (lesson.kind === 'article') {
        assert.doesNotMatch(html, /data-player|\/attacks\.(js|css)/)
        for (const section of lesson.sections) assert.ok(html.includes(section.heading))
        if (lesson.exchange) {
          const { participants, messages } = lesson.exchange
          assert.ok(html.includes('通信の流れ'))
          for (const message of messages) {
            if (participants.length === 2) assert.ok(!message.route.includes('M'), url)
            assert.ok(html.includes(`data-route="${message.route}"`))
            assert.ok(html.includes(message.label))
          }
        }
      }
      if (lesson.quiz) assert.ok(html.includes(`data-quiz="${lesson.quiz.answer}"`))
      for (const source of lesson.sources ?? []) assert.equal(new URL(source.url).protocol, 'https:')
    }
  }
})

test('unknown addresses and lessons in the wrong collection return 404', async () => {
  for (const path of ['/contents/unknown', '/contents/law/xss', '/contents/attacks/personal-data', '/contents/unknown/phishing']) {
    assert.equal((await app.request(path, {}, local)).status, 404, path)
  }
})

test('a new field can contain just one reading with no subject, quiz or diagram', () => {
  const collection: Collection = {
    slug: 'basics', title: '基礎知識', description: '用語の整理',
    lessons: [{
      kind: 'article', slug: 'units', name: '単位', summary: '情報量の単位',
      sections: [{ heading: 'ビットとバイト', text: '1バイトは8ビットです。' }],
    }],
  }
  const html = LessonPage({ collection, lesson: collection.lessons[0] }).toString()
  assert.match(html, /1バイトは8ビットです。/)
  assert.match(html, /href="\/contents\/basics\/units" aria-current="page"/)
  assert.doesNotMatch(html, /<script|理解度チェック|試験のポイント|参考資料|次のテーマ|最初のテーマ|を演習する/)
})
