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
