import { test, expect } from '@playwright/test'

test('guides individual image import and ZIP submissions with independent local checklists', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => Object.assign(window, { copied: value }),
      },
    })
  })
  await page.goto('/publish')
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: 'LINE Sticker Maker' })).toHaveAttribute('target', '_blank')
  await expect(main.getByText(/Only the creator gets it free/)).toBeVisible()
  await main.getByRole('checkbox').first().check()
  await page.reload()
  await expect(main.getByRole('checkbox').first()).toBeChecked()
  await main.getByRole('link', { name: 'Animated ZIP' }).click()
  await expect(main.getByText(/transparent APNGs/)).toBeVisible()
  await expect(main.getByRole('checkbox').first()).not.toBeChecked()
  await main.getByLabel('Public nickname').fill('Mika')
  await main.getByRole('button', { name: /Copy.*Title/ }).click()
  expect(await page.evaluate(() => (window as Window & { copied?: string }).copied)).toBe('Mika Replies')
  const id = main.getByLabel('Released package ID')
  const shop = main.getByRole('link', { name: 'Open set in LINE' })
  for (const value of ['https://example.com/1', '0', '1/2', '1?x', '1e6']) {
    await id.fill(value)
    await expect(shop).toHaveCount(0)
  }
  await id.fill('12345678')
  await expect(shop).toHaveAttribute('href', 'https://line.me/R/shop/sticker/detail/12345678')
  await main.getByRole('link', { name: 'Static ZIP' }).click()
  await expect(main.getByText(/370 × 320/)).toBeVisible()
  await expect(main.getByRole('link', { name: 'LINE Creators Market' })).toHaveAttribute(
    'href',
    'https://creator.line.me/en/'
  )
})
