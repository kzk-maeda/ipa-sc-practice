import { test, expect } from '@playwright/test'

test.use({ javaScriptEnabled: true })

test.beforeEach(async ({ context }) => {
  await context.route('**/booklets/**', route => route.fulfill({ status: 204 }))
})

test('comparison waits for a pending autosave and unchanged saves keep the assessment', async ({ page }) => {
  const path = '/afternoon/2025-spring/4'
  await page.goto(path)
  const first = page.getByLabel('設問1 サーバ名')
  const status = page.locator('[data-draft-status]')
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route(path, async route => {
    await held
    await route.continue()
  }, { times: 1 })
  try {
    await first.fill('保存中の答案')
    await expect(status).toHaveText('保存中…')
    await page.locator('[data-tab="2"]').click()
    await page.getByLabel('設問2 （1）a').fill('保存中に追加した答案')
    await page.getByRole('button', { name: '保存して解答例と照合' }).click()
  } finally {
    release()
  }
  await expect(page.getByText('保存中の答案', { exact: true })).toBeVisible()
  await expect(page.getByText('保存中に追加した答案', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '理解できた' }).click()
  await page.getByRole('link', { name: '答案を編集' }).click()
  const version = await page.locator('[name=revision]').inputValue()
  await page.getByRole('button', { name: '下書きを保存' }).click()
  await expect(status).toHaveText('保存しました。')
  await expect(page.locator('[name=revision]')).toHaveValue(version)
  await expect(page.locator('[data-draft-badge]')).toHaveText('理解できた')
  await first.fill('修正した答案')
  await expect(status).toHaveText('自動保存しました。')
  await expect(page.locator('[data-draft-badge]')).toHaveText('下書き')
  await page.reload()
  await expect(first).toHaveValue('修正した答案')
  await expect(page.locator('[data-draft-badge]')).toHaveText('下書き')
})

test('recover unsent text in the same tab and stop on a competing revision', async ({ page, context, baseURL }) => {
  const path = '/afternoon/2025-spring/3'
  const first = page.getByLabel('設問1 （1）下線①')
  const status = page.locator('[data-draft-status]')
  const stale = await context.newPage()
  await stale.goto(path)
  await page.goto(path)
  const mismatched = await page.request.post(path, {
    headers: { Origin: baseURL!, Accept: 'application/json' },
    form: { draftKey: 'different-user', intent: 'draft', revision: '0', answer1: '保存しない', answer2: '', answer3: '', answer4: '' },
  })
  expect(mismatched.status()).toBe(409)
  await page.route(path, route => route.request().method() === 'POST'
    ? route.fulfill({ status: 503, json: {} }) : route.continue())
  await first.fill('電波が悪い場所での答案')
  await expect(status).toContainText('保存できませんでした')
  await page.reload()
  await expect(first).toHaveValue('電波が悪い場所での答案')
  await page.unroute(path)
  await expect(status).toHaveText('自動保存しました。')

  const otherText = stale.getByLabel('設問1 （1）下線①')
  await otherText.fill('別タブの入力')
  await expect(stale.locator('[data-draft-status]')).toContainText('自動保存を停止')
  await expect(otherText).toHaveValue('別タブの入力')
  await stale.reload()
  await expect(otherText).toHaveValue('別タブの入力')
  await expect(stale.getByRole('button', { name: '下書きを保存' })).toBeDisabled()
  stale.once('dialog', dialog => dialog.accept())
  await stale.getByRole('button', { name: '未保存の変更を破棄して再読込' }).click()
  await expect(otherText).toHaveValue('電波が悪い場所での答案')
  await expect(otherText).toBeEditable()
  await page.reload()
  await expect(first).toHaveValue('電波が悪い場所での答案')
})
