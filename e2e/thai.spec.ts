import { expect, test } from '@playwright/test'

test('a Thai link sets the language across reloads and the reply picker keeps edits per set', async ({ page }) => {
  await page.goto('/th')
  await expect(page.locator('html')).toHaveAttribute('lang', 'th')
  await expect(page.getByRole('combobox', { name: 'ภาษา', exact: true })).toHaveValue('th')
  await page.getByRole('button', { name: 'คอร์กี้' }).click()
  await page.getByRole('link', { name: 'ลองทั้ง 8 แบบ' }).click()
  await expect(page).toHaveURL('/create/instant?sample=dog&set=1')
  await page.reload()
  const dialog = page.getByRole('dialog')
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  await expect(dialog.getByRole('combobox', { name: 'ภาษาสติกเกอร์' })).toHaveValue('th')
  await button('ครอบครัว').click()
  await dialog.getByLabel('ชื่อเล่น (ไม่บังคับ)').fill('นิด')
  await button('สติกเกอร์ 2 นิด กินข้าวยัง').click()
  await dialog.getByLabel('ข้อความบนสติกเกอร์').fill('มากินข้าวกัน')
  for (const [pack, caption] of [
    ['ตรุษจีน', 'ซินเจียยู่อี่'],
    ['ปีใหม่ญี่ปุ่น', 'สวัสดีปีใหม่!'],
    ['วันแม่', 'สุขสันต์วันแม่'],
    ['วันเกิด', 'นิด สุขสันต์วันเกิด!'],
  ]) {
    await button(pack).click()
    await expect(button('สติกเกอร์ 1 ' + caption)).toBeVisible()
    await expect(dialog.locator('.reply-grid button')).toHaveCount(8)
  }
  await button('ครอบครัว').click()
  await expect(button('สติกเกอร์ 2 มากินข้าวกัน')).toBeVisible()
})

test.describe('Thai device language', () => {
  test.use({ locale: 'th-TH' })
  test('browser preferences yield to an explicit language choice', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'th')
    await page.getByRole('combobox', { name: 'ภาษา', exact: true }).selectOption('en')
    await expect(page).toHaveURL(/\/en$/)
    await page.goto('/login')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })
})
