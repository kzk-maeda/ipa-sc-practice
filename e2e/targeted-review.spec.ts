import { expect, test } from '@playwright/test'

test('practice from the review list hides the correct answer until grading and keeps the original answer', async ({ page, baseURL }) => {
  const headers = { Origin: baseURL!, Accept: 'application/json' }
  const id = crypto.randomUUID()
  const url = `/sessions/${id}/items/1`
  await page.request.post('/sessions', { headers, data: { formId: 'a1:2025:spring', clientSessionId: id } })
  await page.request.post(url + '/answer', { headers, data: { choice: 'イ', clientAttemptId: crypto.randomUUID() } })
  await page.request.post(url + '/review', { headers, data: { marked: '1' } })
  await page.goto('/progress?subject=a1')
  await page.getByRole('link', { name: '要復習にした問題' }).click()
  const row = page.locator('.catalog-row').filter({ has: page.locator(`a[href="${url}#result"]`) })
  await row.getByRole('link', { name: /再挑戦/ }).click()
  await expect(page.locator('#result')).toHaveCount(0)
  await page.locator('input[value="ア"]').check()
  await page.getByRole('button', { name: '採点する' }).click()
  await expect(page.locator('.result-summary h2')).toHaveText('正解')
  await expect(page.locator('#result')).toContainText(/次回 \d{4}-\d\d-\d\d/)
  await page.getByRole('link', { name: '元の回答を見る' }).click()
  await expect(page.locator('#result')).toContainText('不正解')
  await expect(page.getByRole('button', { name: '要復習を解除' })).toBeVisible()
})
