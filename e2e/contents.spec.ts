import { expect, test } from '@playwright/test'

test('choose a field from the main menu, read, and switch topics without JavaScript', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'コンテンツ', exact: true }).click()
  const filters = page.getByRole('navigation', { name: '分野で絞り込む' })
  await expect(page.getByRole('heading', { name: 'フィッシング' })).toBeVisible()
  await filters.getByRole('link', { name: /法令・制度/ }).click()
  await expect(page).toHaveURL(/\/contents\/law$/)
  await expect(page.getByRole('heading', { name: 'フィッシング' })).toHaveCount(0)
  await page.getByRole('link', { name: /個人情報と個人データの違い/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('個人情報と個人データの違い')
  await expect(page.getByRole('heading', { name: '紙の申込書に索引を付けたら' })).toBeVisible()
  await page.getByText('正答と解説を見る').click()
  await expect(page.getByText('正答は「個人情報にも個人データにも当たる」')).toBeVisible()
  await page.getByRole('link', { name: /次のテーマ/ }).click()
  await expect(page).toHaveURL(/\/contents\/law\/outsourcing$/)
  await page.getByRole('navigation', { name: 'パンくず' }).getByRole('link', { name: 'コンテンツ' }).click()
  await expect(page).toHaveURL(/\/contents$/)
})

test.describe('reading with interactive quiz', () => {
  test.use({ javaScriptEnabled: true })

  test('answer and retry independently of the diagram player', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/contents/law/personal-data')
    await expect(page.locator('[data-player]')).toHaveCount(0)
    await page.getByRole('button', { name: /個人情報にだけ当たる/ }).click()
    await expect(page.locator('.check-feedback')).toContainText('もう一度')
    await page.getByRole('button', { name: /個人情報にも個人データにも当たる/ }).click()
    await expect(page.locator('.check-feedback')).toContainText('正解です')
    await page.getByText('テーマを選ぶ', { exact: false }).click()
    await page.getByRole('link', { name: '委託と第三者提供の違い', exact: true }).click()
    await expect(page).toHaveURL(/\/contents\/law\/outsourcing$/)
    expect(errors).toEqual([])
  })
})
