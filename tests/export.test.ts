import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import test from 'node:test'
import { app } from '../src/index'
import { exportCsv, type exportRecords } from '../src/study/export'

test('study downloads include all personal attempts, current marks and saved answers without account or chat data', async t => {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  for (const file of readdirSync('migrations').filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync('migrations/' + file, 'utf8'))
  }
  const db = {
    prepare: (sql: string) => ({
      bind: (...values: SQLInputValue[]) => () => ({ results: sqlite.prepare(sql).all(...values) }),
    }),
    batch: async (rows: (() => unknown)[]) => rows.map(query => query()),
  } as unknown as D1Database
  const request = (url: string) => app.request('http://localhost' + url, {}, {
    DB: db, APP_ENV: 'local', ASSETS: { fetch: async () => new Response() },
  })
  const learner = 'local-learner'
  const date = '2020-12-31T15:00:00.000Z'
  const answers = ['"引用",改行\n2行目', '=1+1', '   ＠記号', '']
  for (const user of [learner, 'other']) {
    const answer = sqlite.prepare(`INSERT INTO attempts
      (session_id, position, item_id, item_group, category, choice, confidence, correct, client_attempt_id, answered_at)
      VALUES (?, ?, ?, ?, 'unclassified', 'ア', 'unsure', 1, ?, ?)`)
    for (const [which, form, count] of [['first', 'a1:2024:autumn', 30], ['repeat', 'a1:2024:autumn', 1], ['second', 'a2:2024:autumn', 1]] as const) {
      const session = user + which
      sqlite.prepare('INSERT INTO study_sessions (id, user_id, form_id, corpus_version, started_at) VALUES (?, ?, ?, ?, ?)')
        .run(session, user, form, 'v1', date)
      for (let num = 1; num <= count; num++) answer.run(session, num, form + ':' + num, form + ':' + num, 'attempt-key-' + num, date)
    }
    sqlite.prepare('INSERT INTO review_marks (user_id, item_group) VALUES (?, ?)')
      .run(user, user === learner ? 'a1:2024:autumn:1' : 'a1:2024:autumn:2')
    sqlite.prepare(`INSERT INTO afternoon_work (user_id, paper_id, case_number, answers, assessment, revision, updated_at)
      VALUES (?, '2025-autumn', 1, ?, 'revisit', 1, ?)`)
      .run(user, JSON.stringify(user === learner ? answers : ['別の利用者']), date)
  }
  const download = await request('/progress/export/json?user=other')
  assert.equal(download.status, 200)
  assert.match(download.headers.get('Content-Disposition')!, /^attachment; filename="ipa-sc-study-.*\.json"$/)
  assert.equal(download.headers.get('Cache-Control'), 'private, no-store')
  const data = await download.json() as Awaited<ReturnType<typeof exportRecords>>
  assert.equal(data.attempts.length, 32)
  assert.deepEqual(data.reviewMarks, ['a1:2024:autumn:1'])
  assert.deepEqual(data.afternoon, [{ paper_id: '2025-autumn', case_number: 1, assessment: 'revisit', updated_at: date, answers }])
  assert.doesNotMatch(JSON.stringify(data), /local-learner|attempt-key|other|session_id|user_id|question|prompt|chat/)
  const csv = await request('/progress/export/csv')
  assert.match(csv.headers.get('Content-Type')!, /text\/csv; charset=utf-8/)
  const bytes = new Uint8Array(await csv.arrayBuffer())
  assert.deepEqual(bytes.subarray(0, 3), new Uint8Array([0xef, 0xbb, 0xbf]))
  const text = new TextDecoder().decode(bytes)
  assert.equal(text.split('\r\n').length, 1 + 32 + answers.length + 1)
  assert.match(text, /"A-1".*"正解","自信なし","要復習"/)
  assert.match(text, /"A-2".*"2021-01-01 00:00:00"/)
  assert.match(text, /"B".*"""引用"",改行\n2行目".*"要復習"/)
  assert.ok(text.includes(`"'=1+1"`) && text.includes(`"'   ＠記号"`))
  assert.doesNotMatch(text, /別の利用者|local-learner|attempt-key|other/)
  assert.equal((await request('/progress/export/html')).status, 404)
  const sheet = { legacy: ['前の記録', '', '', ''], fields: { 's1-a': 'できる', 's2-4-e': '項目E', 's2-4-g': '項目G' } }
  sqlite.prepare('UPDATE afternoon_work SET answers = ? WHERE user_id = ?').run(JSON.stringify(sheet), learner)
  const updated = await (await request('/progress/export/json')).json() as Awaited<ReturnType<typeof exportRecords>>
  assert.deepEqual(updated.afternoon[0].answers, ['旧答案　前の記録\na　できる', '（4）e　項目E\n（4）g　項目G', '', ''])
  const exported = await (await request('/progress/export/csv')).text()
  assert.match(exported, /（4）e　項目E\n（4）g　項目G/)
  assert.doesNotMatch(exported, /別の利用者/)
})

test('CSV protects spreadsheet formula prefixes and leaves original JSON answers untouched', () => {
  const answers = ['=1', '+a', '-1', '@a', '＝a', '＋a', '－a', '＠a', '\t1', '\r10', '\nabc', '\u200B =a']
  const csv = exportCsv({
    schemaVersion: 1, exportedAt: '', attempts: [], reviewMarks: [],
    afternoon: [{ paper_id: '2025-autumn', case_number: 1, answers, assessment: null, updated_at: new Date().toISOString() }],
  })
  for (const answer of answers) assert.ok(csv.includes(`"'${answer}"`))
})

test('CSV identifies each legacy booklet even when the date and question number match', () => {
  const csv = exportCsv({
    schemaVersion: 1, exportedAt: '', attempts: [], reviewMarks: [],
    afternoon: ['2020-october-pm1', '2020-october-pm2', '2025-spring'].map((paper_id, index) => ({
      paper_id, case_number: 1, answers: ['解答' + index], assessment: null, updated_at: new Date().toISOString(),
    })),
  })
  assert.match(csv, /"B","2020年 10月 午後Ⅰ","1","1","","解答0"/)
  assert.match(csv, /"B","2020年 10月 午後Ⅱ","1","1","","解答1"/)
  assert.match(csv, /"B","2025年 春期","1","1","","解答2"/)
})
