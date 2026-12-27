import { expect, test, type Page } from '@playwright/test'
import { samplePDF } from './pdf'

test.use({ javaScriptEnabled: true, extraHTTPHeaders: { 'X-Test-AI': 'stream' } })

async function start(page: Page, origin: string) {
  const clientSessionId = crypto.randomUUID()
  const response = await page.request.post('/sessions', {
    headers: { Origin: origin, Accept: 'application/json' },
    data: { formId: 'a2:2025:spring', clientSessionId },
  })
  expect(response.ok()).toBeTruthy()
  return '/sessions/' + clientSessionId + '/items/'
}

test('question links, back and grading reuse one booklet and preserve choices by question', async ({ page, baseURL }) => {
  const path = await start(page, baseURL!)
  let downloads = 0
  let loads = 0
  page.on('request', request => { if (request.isNavigationRequest()) loads++ })
  await page.route('**/booklets/**', route => {
    downloads++
    return route.fulfill({ contentType: 'application/pdf', body: samplePDF(5) })
  })
  await page.goto(path + 1)
  const canvas = page.locator('[data-booklet] canvas')
  const current = page.locator('.question-grid [aria-current]')
  await expect(canvas).toHaveAccessibleName(/3ページ目/)
  await canvas.evaluate(element => element.dataset.original = 'yes')
  const choice = page.getByRole('radio', { name: 'ア', exact: true })
  await choice.check()
  await page.getByLabel('自信度').selectOption('sure')
  await page.getByRole('link', { name: '問2、未回答' }).click()
  await expect(current).toHaveText('2')
  await expect(page).toHaveTitle(/^問2 /)
  await expect(canvas).toHaveAttribute('data-original', 'yes')
  await expect(choice).not.toBeChecked()
  await page.getByRole('link', { name: '問3、未回答' }).click()
  await expect(canvas).toHaveAccessibleName(/4ページ目/)
  await page.goBack()
  await expect(current).toHaveText('2')
  await page.goForward()
  await expect(current).toHaveText('3')
  await page.getByRole('link', { name: '問1、未回答' }).click()
  await expect(choice).toBeChecked()
  await expect(page.getByLabel('自信度')).toHaveValue('sure')
  await page.getByRole('button', { name: '回答する' }).click()
  await expect(page.locator('#result-title')).toBeVisible()
  await expect(current).toHaveAccessibleName(/問1、不?正解/)
  await page.getByRole('link', { name: '次の問題' }).click()
  await expect(current).toHaveText('2')
  await expect(canvas).toHaveAccessibleName(/3ページ目/)
  expect(downloads).toBe(1)
  expect(loads).toBe(1)
})

test('booklet chat reads on open, keeps edits per question and allows manual recovery', async ({ page, baseURL }) => {
  const path = await start(page, baseURL!)
  for (const number of [1, 2]) {
    await page.request.post(path + number + '/answer', {
      headers: { Origin: baseURL!, Accept: 'application/json' },
      data: { choice: 'ア', clientAttemptId: crypto.randomUUID() },
    })
  }
  let scans = 0
  let posts = 0
  await page.route('**/booklets/**', route => route.fulfill({ contentType: 'application/pdf', body: samplePDF(5) }))
  await page.route('**/booklet-scan.js', route => {
    scans++
    return route.fulfill({ contentType: 'text/javascript', body: `
      export async function readQuestion(image, index, count) {
        if (index !== 0 || count !== 2) throw new Error('No text')
        return '問1の文章'
      }` })
  })
  page.on('request', request => { if (request.url().endsWith('/ai') && request.method() === 'POST') posts++ })
  await page.goto(path + 1)
  const open = page.getByRole('button', { name: 'AI解説を開く' })
  const close = page.getByRole('button', { name: 'AI解説を閉じる' })
  const material = page.locator('[name=bookletText]')
  const input = page.getByLabel('質問', { exact: true })
  await page.getByRole('button', { name: '次のページ' }).click()
  await expect(page.locator('[data-page-label]')).toHaveText('4 / 5ページ')
  expect(scans).toBe(0)
  await open.click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName(/問1/)
  await expect(material).toHaveValue('問1の文章')
  await expect(page.locator('[data-page-label]')).toHaveText('3 / 5ページ')
  expect(posts).toBe(0)
  await page.locator('.ai-booklet summary').click()
  await material.fill('問1の修正済みの文章')
  await page.locator('.ai-booklet summary').click()
  await input.fill('問1の下書き')
  await close.click()
  await page.locator('.question-grid a').nth(1).click()
  await expect(page.locator('#question-title')).toContainText('02')
  await open.click()
  await expect(material).toBeVisible()
  await expect(input).toHaveValue('')
  await expect(material).toHaveValue('')
  await material.fill('問2の文章と選択肢')
  await page.getByRole('button', { name: '解き方の考え方' }).click()
  await expect(page.locator('.ai-answer strong').first()).toHaveText('ウの 6000 番地')
  await close.click()
  await page.goBack()
  await expect(page.locator('#question-title')).toContainText('01')
  await open.click()
  await expect(input).toHaveValue('問1の下書き')
  await expect(material).toHaveValue('問1の修正済みの文章')
  await expect(page.locator('.ai-turn')).toHaveCount(0)
  expect(posts).toBe(1)
})

test('text questions keep a floating chat when optional rendering fails', async ({ page, baseURL }) => {
  const clientSessionId = crypto.randomUUID()
  const headers = { Origin: baseURL!, Accept: 'application/json' }
  const path = '/sessions/' + clientSessionId + '/items/1'
  await page.request.post('/sessions', { headers, data: { formId: 'a2:2025:autumn', clientSessionId } })
  await page.route('**/vendor/markdown.js', route => route.abort())
  await page.goto(path)
  await page.getByRole('radio', { name: /^エ/ }).check()
  await page.getByRole('button', { name: '回答する' }).click()
  await expect(page.locator('.chat-panel')).toBeHidden()
  const open = page.getByRole('button', { name: 'AI解説を開く' })
  await open.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCSS('position', 'fixed')
  await dialog.getByRole('button', { name: 'なぜこの選択肢？' }).click()
  await expect(dialog.locator('.ai-answer')).toContainText('<script>学習メモ</script>')
  await expect(dialog.locator('script')).toHaveCount(0)
  await dialog.getByRole('button', { name: '最大化' }).click()
  await dialog.getByRole('button', { name: 'AI解説を閉じる' }).click()
  await expect(page.locator('.chat-panel')).toBeHidden()

  // Even if the whole study module fails to load, the saved conversation
  // remains accessible in a declarative popover, with server-rendered Markdown.
  await page.route('**/vendor/study.js', route => route.abort())
  await page.reload()
  await expect(page.locator('.chat-panel')).toBeHidden()
  await open.click()
  await expect(dialog).toHaveCSS('position', 'fixed')
  await expect(dialog.locator('table')).toBeVisible()
  await dialog.getByRole('button', { name: 'AI解説を閉じる' }).click()
  await expect(dialog).toBeHidden()
})

test('LaTeX renders in a streamed chat and in the saved answer on reload', async ({ page, baseURL }) => {
  const clientSessionId = crypto.randomUUID()
  const headers = { Origin: baseURL!, Accept: 'application/json' }
  const path = '/sessions/' + clientSessionId + '/items/1'
  await page.setExtraHTTPHeaders({ 'X-Test-AI': 'math' })
  await page.request.post('/sessions', { headers, data: { formId: 'a1:2025:autumn', clientSessionId } })
  await page.request.post(path + '/answer', { headers, data: { choice: 'エ', clientAttemptId: crypto.randomUUID() } })
  await page.goto(path)
  await page.getByRole('button', { name: 'AI解説を開く' }).click()
  await page.getByRole('button', { name: '解き方の考え方' }).click()
  const answer = page.getByRole('dialog').locator('.ai-answer')
  const verify = async () => {
    await expect(answer.locator('.math-inline mi')).toHaveText('ρ')
    await expect(answer.locator('math[display=block] msub')).toBeVisible()
    const fraction = answer.locator('mfrac')
    await expect(fraction).toBeVisible()
    const bounds = (await fraction.boundingBox())!
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await expect(answer).toContainText('となります。')
  }
  await verify()
  await page.reload()
  await verify()
})

test.describe('desktop chat window', () => {
  test.use({ viewport: { width: 1260, height: 920 }, isMobile: false, hasTouch: false })

  test('moves, resizes, maximizes and closes without losing a draft', async ({ page, baseURL }) => {
    const path = await start(page, baseURL!)
    await page.request.post(path + '1/answer', {
      headers: { Origin: baseURL!, Accept: 'application/json' },
      data: { choice: 'ア', clientAttemptId: crypto.randomUUID() },
    })
    await page.route('**/booklets/**', route => route.abort())
    await page.goto(path + 1)
    const open = page.getByRole('button', { name: 'AI解説を開く' })
    await open.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const initial = (await dialog.boundingBox())!
    async function drag(selector: string, dx: number, dy: number) {
      const { x, y } = (await dialog.locator(selector).boundingBox())!
      await page.mouse.move(x + 8, y + 8)
      await page.mouse.down()
      await page.mouse.move(x + 8 + dx, y + 8 + dy, { steps: 6 })
      await page.mouse.up()
    }
    await drag('.ai-heading', -200, -80)
    expect((await dialog.boundingBox())!.x).toBeLessThan(initial.x - 150)
    await drag('.chat-resize', 120, 60)
    const resized = (await dialog.boundingBox())!
    expect(resized.width).toBeGreaterThan(initial.width + 80)
    await dialog.getByRole('button', { name: '最大化' }).click()
    expect((await dialog.boundingBox())!.width).toBeGreaterThan(1200)
    await dialog.getByRole('button', { name: '元のサイズに戻す' }).click()
    expect((await dialog.boundingBox())!.width).toBe(resized.width)
    const input = page.getByLabel('質問', { exact: true })
    await input.fill('この問題の下書き')
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await open.click()
    await expect(input).toHaveValue('この問題の下書き')
  })
})
