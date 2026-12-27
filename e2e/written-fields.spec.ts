import { expect, test } from '@playwright/test'
import { samplePDF } from './pdf'

test.use({ javaScriptEnabled: true })

test('mobile: answer the 13 slots, jump to the question page and resume without an extra PDF fetch', async ({ page }) => {
  let downloads = 0
  await page.route('**/booklets/**', route => {
    downloads++
    return route.fulfill({ contentType: 'application/pdf', body: samplePDF(8) })
  })
  await page.goto('/afternoon/2025-autumn/1')
  const canvas = page.locator('[data-booklet] canvas')
  await expect(canvas).toHaveAccessibleName(/2ページ目/)
  await expect(page.locator('[data-slot]')).toHaveCount(13)
  await expect(page.locator('[data-progress]')).toHaveText('0 / 13 欄')
  await expect(page.locator('body')).not.toContainText('プロジェクト進捗管理')
  await page.getByRole('link', { name: '設問を見る p.7' }).click()
  await expect(canvas).toHaveAccessibleName(/7ページ目/)
  expect(downloads).toBe(1)
  await page.getByRole('link', { name: '解答欄' }).click()
  const first = page.getByRole('radio', { name: '設問1 a できる' })
  await first.check()
  await page.getByRole('button', { name: '設問1 a の選択を解除' }).click()
  await expect(first).not.toBeChecked()
  await first.check()
  await page.getByRole('radio', { name: '設問1 b できない' }).check()
  await expect(page.locator('[data-tab="1"]')).toContainText('2 / 2')
  await page.locator('[data-missing]').click()
  await expect(page.getByLabel('設問2 （1）機能名')).toBeFocused()
  await page.getByLabel('設問2 （4）e').fill('項目E')
  await page.getByLabel('設問2 （4）f').fill('項目F')
  await page.getByLabel('設問2 （4）g').fill('項目G')
  await page.getByRole('button', { name: '答案一覧' }).click()
  await expect(page.locator('[data-part]:visible')).toHaveCount(4)
  await expect(page.locator('[data-progress]')).toHaveText('5 / 13 欄')
  await expect(page.locator('[data-draft-status]')).toHaveText('自動保存しました。')
  await page.reload()
  await expect(page.getByLabel('設問2 （4）f')).toHaveValue('項目F')
  await page.locator('[data-tab="1"]').click()
  await expect(first).toBeChecked()
  await page.getByRole('button', { name: '保存して解答例と照合' }).click()
  await expect(page.locator('.pm-review dl > div').filter({ hasText: '（4）g' })).toContainText('項目G')
  await expect(page.locator('.pm-review')).toContainText('未回答')
  await page.getByRole('link', { name: '答案を編集' }).click()
  await page.getByLabel('設問2 （4）f').fill('再編集')
  await page.getByRole('button', { name: '下書きを保存' }).click()
  await expect(page.locator('[data-draft-status]')).toHaveText('保存しました。')
  await page.reload()
  await expect(page.getByLabel('設問2 （4）f')).toHaveValue('再編集')
})

test('previous free text survives alongside new answers and limits count Unicode characters', async ({ page, baseURL }) => {
  const path = '/afternoon/2025-spring/2'
  const existing = '旧欄の内容（f）再確認'
  const response = await page.request.post(path, {
    headers: { Origin: baseURL! }, maxRedirects: 0,
    form: { revision: '0', intent: 'draft', answer1: '', answer2: existing, answer3: '', answer4: '', answer5: '', answer6: '' },
  })
  expect(response.status()).toBe(303)
  await page.route('**/booklets/**', route => route.fulfill({ status: 204 }))
  await page.goto(path)
  await page.getByLabel('設問1 a').selectOption('イ')
  await page.locator('[data-tab="2"]').click()
  await expect(page.getByLabel('設問2 の以前の答案')).toHaveValue(existing)
  await expect(page.locator('#part-2')).toContainText('順不同')
  const field = page.getByLabel('設問2 f')
  await field.fill('💡'.repeat(21))
  await expect(page.locator('[data-slot="s2-f"] [data-count]')).toHaveText('21 / 20字')
  await expect(page.locator('[data-slot="s2-f"] textarea:invalid')).toHaveCount(1)
  await field.fill('💡'.repeat(20))
  await page.getByRole('button', { name: '保存して解答例と照合' }).click()
  await expect(page.locator('.pm-review')).toContainText(existing)
  await expect(page.locator('.pm-review')).toContainText('💡'.repeat(20))
  // The 204 fixture inserts a message above the edit link on mobile.
  const booklet = page.getByRole('region', { name: '公式解答例' })
  await expect(booklet.getByRole('status')).toContainText('IPAの原本を開く')
  await page.getByRole('link', { name: '答案を編集' }).click()
  await expect(page).toHaveURL(path)
  await expect(page.getByLabel('設問1 a')).toHaveValue('イ')
  await page.locator('[data-tab="2"]').click()
  await expect(field).toHaveValue('💡'.repeat(20))
  await expect(page.getByLabel('設問2 の以前の答案')).toHaveValue(existing)
})

test.describe('desktop answer sheet', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false,
    extraHTTPHeaders: { 'X-Test-AI': 'written' } })

  test('multiple selections stay together across comparison and editing', async ({ page }) => {
    await page.route('**/booklets/**', route => route.fulfill({ status: 204 }))
    await page.goto('/afternoon/2025-autumn/2')
    const first = page.getByRole('checkbox', { name: '設問1 該当する記号を全て選択 ア' })
    await first.check()
    await page.getByRole('checkbox', { name: '設問1 該当する記号を全て選択 カ' }).check()
    await expect(page.locator('[data-progress]')).toHaveText('1 / 15 欄')
    await page.getByRole('button', { name: '保存して解答例と照合' }).click()
    await expect(page.locator('.pm-review')).toContainText('ア、カ')
    await page.getByRole('button', { name: 'AIに添削を依頼する' }).click()
    await expect(page.locator('#feedback strong')).toHaveText('設問1 該当する記号を全て選択')
    await expect(page.locator('#feedback')).toContainText('入力した記号は「ア、カ」です。')
    await page.getByRole('link', { name: '答案を編集' }).click()
    await page.locator('[data-tab="1"]').click()
    await expect(first).toBeChecked()
    await expect(page.locator('input:checked')).toHaveCount(2)
  })
})

test('the permissions table fits a small phone and keeps each row and column separate', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.route('**/booklets/**', route => route.fulfill({ status: 204 }))
  await page.goto('/afternoon/2025-autumn/4')
  await page.locator('[data-tab="2"]').click()
  const table = page.getByRole('table', { name: '（2）権限の設定' })
  await expect(table.getByRole('combobox')).toHaveCount(18)
  const box = (await table.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(320)
  const design = table.getByLabel('設問2 （2）製造部設計課・読込')
  const sales = table.getByLabel('設問2 （2）営業部・書込')
  await design.selectOption('○')
  await sales.selectOption('×')
  await expect(page.locator('[data-tab="2"]')).toContainText('2 / 21')
  await page.getByRole('button', { name: '下書きを保存' }).click()
  await expect(page.locator('[data-draft-status]')).toHaveText('保存しました。')
  await page.reload()
  await page.locator('[data-tab="2"]').click()
  await expect(design).toHaveValue('○')
  await expect(sales).toHaveValue('×')
  await expect(table.getByLabel('設問2 （2）営業部・読込')).toHaveValue('')
})

test('a page jump while the booklet is loading uses the last requested question page', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/booklets/**', async route => {
    await held
    await route.fulfill({ contentType: 'application/pdf', body: samplePDF(25) })
  })
  await page.goto('/afternoon/2025-autumn/3')
  try {
    await page.locator('[data-tab="4"]').click()
    await page.getByRole('link', { name: '設問を見る p.24', exact: true }).click()
    await page.getByRole('link', { name: '設問を見る p.25', exact: true }).click()
  } finally {
    release()
  }
  await expect(page.locator('[data-booklet] canvas')).toHaveAccessibleName(/25ページ目/)
  await expect(page.getByLabel('設問4 （2）追加する宛先')).toBeVisible()
})

test('the tab can recover an unsaved pre-upgrade section without guessing its sub-question', async ({ page }) => {
  await page.route('**/booklets/**', route => route.fulfill({ status: 204 }))
  await page.goto('/afternoon/2025-spring/2')
  await page.evaluate(`sessionStorage.setItem('afternoon:' + document.querySelector('[name=draftKey]').value,
    JSON.stringify({ revision: document.querySelector('[name=revision]').value, answers: ['', '', '', '旧形式のメモ', '', ''] }))`)
  await page.reload()
  await page.locator('[data-tab="4"]').click()
  const old = page.getByLabel('設問4 の以前の答案')
  await expect(old).toHaveValue('旧形式のメモ')
  await expect(page.getByLabel('設問4 （1）WA-1 の根拠')).toHaveValue('')
  await expect(page.locator('[data-draft-status]')).toHaveText('自動保存しました。')
  await page.reload()
  await page.locator('[data-tab="4"]').click()
  await expect(old).toHaveValue('旧形式のメモ')
})

test('nine-section papers fit a narrow phone and the last field survives a reload', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.route('**/booklets/**', route => route.fulfill({ contentType: 'application/pdf', body: samplePDF(9) }))
  await page.goto('/afternoon/2018-spring-pm1/1')
  const last = page.locator('[data-tab="9"]')
  const box = (await last.boundingBox())!
  expect(box.width).toBeGreaterThanOrEqual(44)
  expect(box.x + box.width).toBeLessThanOrEqual(320)
  await last.click()
  await page.getByRole('link', { name: '設問を見る p.8' }).click()
  await expect(page.locator('[data-booklet] canvas')).toHaveAccessibleName(/8ページ目/)
  const field = page.getByLabel('設問9 h　修正内容')
  await field.fill('境界を確認')
  await page.getByRole('button', { name: '下書きを保存' }).click()
  await expect(page.locator('[data-draft-status]')).toHaveText('保存しました。')
  await page.reload()
  await expect(last).toContainText('1 / 1')
  await last.click()
  await expect(field).toHaveValue('境界を確認')
})
