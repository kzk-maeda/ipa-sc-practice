import { expect, test } from '@playwright/test'

test.use({ extraHTTPHeaders: { 'X-Test-AI': 'stream' } })

test('written feedback needs an explicit request, renders Markdown, and survives self-assessment', async ({ page }) => {
  await page.route('**/booklets/**', route => route.fulfill({ status: 204 }))
  await page.goto('/afternoon/2025-spring/1')
  await expect(page.locator('#feedback')).toHaveCount(0)
  await page.getByLabel('設問4 理由').fill('ソフトウェアの一覧が分かる。')
  await page.getByRole('button', { name: '保存して解答例と照合' }).click()
  const panel = page.getByRole('region', { name: 'AIの参考添削' })
  await expect(panel).toContainText('今回の見積もり $')
  await expect(panel.locator('.ai-answer')).toHaveCount(0)
  await panel.getByRole('button', { name: 'AIに添削を依頼する' }).click()
  await expect(panel.locator('table strong')).toHaveText('4')
  await expect(panel.locator('script')).toHaveCount(0)
  const viewport = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 480 })
  await page.getByRole('link', { name: 'AI添削へ' }).click()
  const jump = (await page.getByRole('navigation', { name: '冊子と答案の移動' }).boundingBox())!
  expect((await panel.boundingBox())!.y).toBeGreaterThanOrEqual(jump.y + jump.height)
  await page.setViewportSize(viewport)
  await page.getByRole('button', { name: '要復習' }).click()
  await expect(page.locator('.question-header .pill')).toHaveText('要復習')
  await page.getByRole('link', { name: '採点講評', exact: true }).click()
  await expect(panel.locator('table')).toBeVisible()
  await expect(panel.getByRole('button')).toHaveCount(0)
  await page.getByRole('link', { name: '答案を編集' }).click()
  await page.getByLabel('設問4 理由').fill('バージョンで脆弱性の影響を判断できる。')
  await page.getByRole('button', { name: '保存して解答例と照合' }).click()
  await expect(panel.locator('.ai-answer')).toHaveCount(0)
  await expect(panel.getByRole('button')).toBeVisible()
})
