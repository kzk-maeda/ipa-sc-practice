import { expect, test } from '@playwright/test'

test('wrapped navigation stays visible above the afternoon jump links and anchor target without scripts', async ({ page }) => {
  await page.route('**/booklets/**', route => route.fulfill({ status: 204 }))
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('/afternoon/2025-autumn/4')
    const jump = page.getByRole('navigation', { name: '冊子と答案の移動' })
    await jump.getByRole('link', { name: '解答欄' }).click()
    const bar = page.getByRole('banner')
    await expect(bar).toBeInViewport({ ratio: 1 })
    const header = (await bar.boundingBox())!
    const links = (await jump.boundingBox())!
    expect(header.y).toBe(0)
    expect(links.y).toBe(header.height)
    const answer = (await page.locator('#answer-panel').boundingBox())!
    expect(answer.y).toBeGreaterThanOrEqual(links.y + links.height)
    await expect(page.locator('#answer-heading')).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('link', { name: 'AIの利用料金を確認' })).toBeInViewport({ ratio: 1 })
  }
})

test.describe('desktop header', () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false })

  test('the booklet remains below the header and fits the viewport when editing a later section', async ({ page }) => {
    await page.route('**/booklets/**', route => route.fulfill({ status: 204 }))
    await page.goto('/afternoon/2025-autumn/4')
    await page.locator('[data-tab="3"]').click()
    const header = (await page.getByRole('banner').boundingBox())!
    const booklet = (await page.getByRole('region', { name: '公式問題冊子' }).boundingBox())!
    expect(header.y).toBe(0)
    expect(booklet.y).toBeGreaterThanOrEqual(header.height)
    expect(booklet.y + booklet.height).toBeLessThanOrEqual(720)
    await page.getByRole('link', { name: 'AIの利用料金を確認' }).click()
    await expect(page).toHaveURL(/#ai-costs$/)
    expect((await page.locator('#ai-costs').boundingBox())!.y).toBeGreaterThanOrEqual(header.height)
  })
})
