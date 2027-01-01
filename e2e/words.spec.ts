import { expect, test } from '@playwright/test'

test('mobile flashcards work without scripts and only a rating schedules a review', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: '単語帳', exact: true }).click()
  await page.getByRole('link', { name: '手入力' }).click()
  await page.locator('[name="term"]').fill('RPO')
  await page.locator('[name="definition"]').fill('復旧時点の目標')
  await page.getByRole('button', { name: '単語を登録' }).click()
  await expect(page.getByRole('status')).toContainText('登録しました')
  await page.getByRole('link', { name: 'ジャンル別' }).tap()
  const group = page.locator('.word-genre')
  await expect(group.locator('summary')).toContainText('未分類')
  await group.locator('summary').tap()
  await expect(group.locator('.word-list')).toBeHidden()
  await group.locator('summary').tap()
  await group.getByRole('link', { name: /RPO/ }).click()
  await expect(page.locator('.word-definition')).toHaveText('復旧時点の目標')
  await page.goto('/')
  await page.getByRole('link', { name: '学習を始める', exact: true }).click()
  const front = page.locator('.word-card summary')
  await expect(front).toContainText('RPO')
  await expect(page.getByText('復旧時点の目標')).toBeHidden()
  await front.tap()
  await expect(page.getByText('復旧時点の目標')).toBeVisible()
  await page.reload()
  await expect(front).toContainText('RPO')
  await front.tap()
  const rating = page.getByRole('button', { name: /覚えている/ })
  await expect(rating).toContainText('1日後')
  const bounds = (await rating.boundingBox())!
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await rating.tap()
  await expect(page.getByRole('status')).toContainText('記録しました')
  await page.getByRole('link', { name: '学習履歴' }).click()
  await page.getByRole('link', { name: /RPO.*思い出せた/ }).click()
  await page.getByRole('button', { name: '学習を一時停止' }).click()
  await expect(page.getByRole('button', { name: '学習を再開' })).toBeVisible()
  await page.getByText('この単語を削除').click()
  await page.getByRole('button', { name: '履歴も含めて削除する' }).click()
  await expect(page.locator('.word-list')).toHaveCount(0)
})

test.describe('card gestures', () => {
  test.use({ javaScriptEnabled: true })

  test('tap either face, ignore short and vertical gestures, and save a swipe just once', async ({ page, baseURL }) => {
    for (const [term, importance] of [['DNS', '3'], ['TLS', '1']]) {
      const registered = await page.request.post('/words', {
        headers: { Origin: baseURL! }, maxRedirects: 0,
        form: { term, importance, category: 'network', sense: '', requestId: crypto.randomUUID(),
          definition: term + 'の解説', tip: '', full_name: '' },
      })
      expect(registered.status()).toBe(303)
    }
    await page.goto('/words/study')
    const card = page.locator('.word-card')
    const front = card.locator('summary')
    const answer = card.locator('.word-definition')
    await expect(card).toHaveAttribute('data-swipe', '')
    await expect(front).toContainText('DNS')
    await front.tap()
    await expect(answer).toHaveText('DNSの解説')
    await answer.tap()
    await expect(answer).toBeHidden()
    const drag = async (dx: number, dy = 0) => {
      const rect = (await card.boundingBox())!
      const x = rect.x + rect.width / 2
      const y = rect.y + rect.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + dx, y + dy, { steps: 8 })
      await page.mouse.up()
    }
    const reviews = async () => (await (await page.request.get('/words/export/json')).json()).reviews
    await drag(30)
    await drag(-110, 130)
    await expect(answer).toBeHidden()
    expect(await reviews()).toHaveLength(0)
    await page.route('**/words/*/reviews', route => route.abort(), { times: 1 })
    await drag(120)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(front).toContainText('DNS')
    await drag(120)
    await expect(front).toContainText('TLS')
    await expect(answer).toBeHidden()
    await front.press('Enter')
    await expect(answer).toBeVisible()
    await front.press('Space')
    await expect(answer).toBeHidden()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await front.press('Enter')
    await expect(answer).toBeVisible()
    await front.press('Space')
    await expect(answer).toBeHidden()
    await front.tap()
    await expect(answer).toBeVisible()

    // WebKit exposes native taps but no touch-drag API. Exercise the pointer
    // cancellation path and a left swipe on the reverse with touch events.
    const touch = async (type: string, x: number) => card.dispatchEvent(type, {
      pointerType: 'touch', pointerId: 9, isPrimary: true, clientX: x, clientY: 210, button: 0,
    })
    await touch('pointerdown', 240)
    await touch('pointermove', 100)
    await touch('pointercancel', 100)
    await expect(answer).toBeVisible()
    expect(await reviews()).toHaveLength(1)
    await touch('pointerdown', 240)
    await touch('pointermove', 100)
    await touch('pointerup', 100)
    await expect(page.getByRole('heading', { name: '今の学習はここまで' })).toBeVisible()
    const rows = await reviews()
    expect(rows.map((r: { rating: number }) => r.rating)).toEqual([3, 1])
    expect(rows[0].next_due - rows[0].reviewed_at).toBe(86_400_000)
    expect(rows[1].next_due - rows[1].reviewed_at).toBe(43_200_000)
  })
})

test.describe('vocabulary after answering', () => {
  test.use({ javaScriptEnabled: true, extraHTTPHeaders: { 'X-Test-AI': 'words' } })

  test('a confirmed registration survives marking for review and moving on', async ({ page, baseURL }) => {
    const id = crypto.randomUUID()
    const url = '/sessions/' + id + '/items/4'
    const headers = { Origin: baseURL!, Accept: 'application/json' }
    await page.request.post('/sessions', { headers, data: { formId: 'a2:2025:autumn', clientSessionId: id } })
    await page.goto(url)
    await expect(page.locator('#add-words')).toHaveCount(0)
    await page.getByRole('radio', { name: /^ア/ }).check()
    await page.getByRole('button', { name: '回答する' }).click()
    await expect(page.locator('#result-title')).toBeVisible()
    const picker = page.locator('#add-words')
    await picker.locator('summary').click()
    await picker.getByRole('checkbox', { name: /RA（PKI）/ }).check()
    await picker.getByRole('button', { name: '単語と費用を確認' }).click()
    await expect(picker).toContainText('AI解説の費用目安')
    await picker.getByRole('button', { name: '1語を単語帳に追加' }).click()
    await expect(picker.locator('[data-word-progress]')).toContainText('登録しました')
    await page.locator('[data-review-form] button').click()
    await page.getByRole('link', { name: '次の問題', exact: true }).click()
    await expect(page.locator('#question-title')).toContainText('05')
    await page.getByRole('link', { name: '単語帳', exact: true }).click()
    await expect(async () => {
      await page.reload()
      await expect(page.locator('.word-list li').filter({ hasText: 'RA（PKI）' })).toContainText('未学習', { timeout: 300 })
    }).toPass({ timeout: 12000 })
    await page.getByRole('link', { name: '学習を始める' }).click()
    await page.locator('.word-card summary').click()
    await expect(page.locator('.word-answer')).toContainText('証明書の申請者を確認し、承認する機関。')
    await page.locator('.word-answer a[href*="/sessions/"]').click()
    await expect(page.locator('#result-title')).toBeVisible()
  })
})

test('a booklet supports confirmation, manual completion and study without scripts or AI', async ({ page, baseURL }) => {
  const id = crypto.randomUUID()
  const headers = { Origin: baseURL!, Accept: 'application/json' }
  const url = '/sessions/' + id + '/items/1'
  await page.route('**/booklets/**', r => r.fulfill({ status: 204 }))
  await page.request.post('/sessions', { headers, data: { formId: 'a2:2025:spring', clientSessionId: id } })
  await page.request.post(url + '/answer', { headers, data: { choice: 'ア', clientAttemptId: crypto.randomUUID() } })
  await page.goto(url)
  await page.locator('#add-words summary').click()
  await page.getByLabel('手入力で追加').fill('DMARC')
  await page.getByRole('button', { name: '単語と費用を確認' }).click()
  await expect(page.locator('main')).toContainText('AIは未設定')
  await page.getByRole('button', { name: '1語を単語帳に追加' }).click()
  await page.getByRole('link', { name: /DMARC.*要確認/ }).click()
  await page.locator('[name=definition]').fill('送信ドメイン認証結果の扱いを指定する')
  await page.getByRole('button', { name: '変更を保存' }).click()
  await expect(page.locator('.word-status').first()).toHaveText('未学習')
})

test.describe('text selections from the explanation', () => {
  test.use({ javaScriptEnabled: true, extraHTTPHeaders: { 'X-Test-AI': 'words' } })

  test.beforeEach(async ({ page, baseURL }) => {
    const id = crypto.randomUUID()
    const url = '/sessions/' + id + '/items/4'
    const headers = { Origin: baseURL!, Accept: 'application/json' }
    await page.request.post('/sessions', { headers, data: { formId: 'a2:2025:autumn', clientSessionId: id } })
    await page.request.post(url + '/answer', { headers, data: { choice: 'ア', clientAttemptId: crypto.randomUUID() } })
    await page.goto(url)
  })

  test('collect two terms without overwriting a typed word or the checked candidate', async ({ page }) => {
    const picker = page.locator('#add-words')
    await picker.locator('summary').click()
    const candidate = picker.getByRole('checkbox', { name: /RA（PKI）/ })
    await candidate.check()
    await picker.getByLabel('手入力で追加').fill('失効確認')
    await picker.getByLabel('文脈（任意）').fill('PKI')
    const chat = page.locator('#ai-window')
    await page.getByRole('button', { name: 'AI解説を開く' }).click()
    await chat.getByRole('button', { name: '解き方の考え方' }).click()
    for (const term of ['本人確認', '電子署名']) {
      if (term === '電子署名') await page.getByRole('button', { name: 'AI解説を開く' }).click()
      await chat.locator('.ai-answer').getByText(term, { exact: true }).selectText()
      await chat.getByRole('button', { name: 'AI解説を閉じる' }).click()
      await picker.locator('[data-word-selection]').click()
    }
    await expect(picker.getByLabel('手入力で追加')).toHaveValue('失効確認')
    await expect(picker.getByLabel('文脈（任意）')).toHaveValue('PKI')
    await expect(candidate).toBeChecked()
    await expect(picker.getByRole('checkbox', { name: '本人確認' })).toBeChecked()
    await expect(picker.getByRole('checkbox', { name: '電子署名' })).toBeChecked()
  })

  test('choose terms in chat, deselect, reselect and confirm exactly once', async ({ page }) => {
    const registrations: string[] = []
    page.on('request', request => {
      if (request.url().endsWith('/words/registrations')) registrations.push(request.url())
    })
    const picker = page.locator('#add-words')
    const chat = page.locator('#ai-window')
    const open = page.getByRole('button', { name: 'AI解説を開く' })
    await open.click()
    await chat.getByRole('button', { name: '解き方の考え方' }).click()
    const collect = async (term: string) => {
      await chat.locator('.ai-answer').getByText(term, { exact: true }).selectText()
      await chat.getByRole('button', { name: new RegExp(term + '.*候補に追加') }).click()
    }
    await collect('本人確認')
    await collect('電子署名')
    await collect('本人確認')
    const view = chat.getByRole('button', { name: '単語候補を見る（2）' })
    await view.click()
    await expect(chat).toBeHidden()
    const first = picker.getByRole('checkbox', { name: '本人確認' })
    await first.uncheck()
    const preview = picker.getByRole('button', { name: '単語と費用を確認' })
    await preview.click()
    await expect(picker.locator('[data-word-confirm] li')).toHaveText([/電子署名/])
    await picker.getByRole('link', { name: '選び直す' }).click()
    await expect(first).not.toBeChecked()
    await open.click()
    await collect('本人確認')
    await view.click()
    await expect(first).toBeChecked()
    await preview.click()
    await expect(picker.locator('[data-word-confirm] li')).toHaveText([/本人確認/, /電子署名/])
    expect(registrations).toHaveLength(0)
    await picker.getByRole('button', { name: '2語を単語帳に追加' }).click()
    await expect(picker.locator('[data-word-progress]')).toContainText('新規 2語を登録しました')
    await expect(preview).toBeVisible()
    await expect(picker.locator('[name=excerpt]')).toHaveCount(0)
    expect(registrations).toHaveLength(1)
    await page.goto('/words')
    await page.reload()
    await expect(page.locator('.word-list')).toContainText('本人確認')
    await expect(page.locator('.word-list')).toContainText('電子署名')
  })
})
