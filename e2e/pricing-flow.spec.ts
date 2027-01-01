import { expect, test } from '@playwright/test'

test('pricing explains the one-time purchase and links to free previews', async ({ page }) => {
  await page.goto('/pricing')
  await expect(page.getByRole('heading', { name: 'Make eight replies for free' })).toBeVisible()
  for (const price of ['$3.99', '$6.99', '$9.99']) {
    await expect(page.getByText(price, { exact: true })).toBeVisible()
  }
  await expect(page.getByText(/needs LINE approval and may cost extra/)).toBeVisible()
  await page.getByRole('link', { name: 'Start free preview' }).click()
  await expect(page).toHaveURL(/\/create$/)
})

const generationId = 'test-generation'
const previewId = 'test-preview'
const resultsUrl = `/create/results?generationId=${generationId}&selected=${previewId}&checkout=success`
const packOrder = { orderId: 'order-1', previewId, styleName: 'Chibi' }

test('reviewing an expired checkout restores the saved pack and local price', async ({ page }) => {
  const orders = [{ ...packOrder, purchaseStatus: 'unpaid', isBound: true, product: 'deluxe',
    checkoutLocale: 'ja', amount: 1480, currency: 'jpy', stickerCount: 24, redraws: 3 }]
  await page.route(`**/api/generations/${generationId}/results`, route => route.fulfill({
    json: { status: 'completed', packs: [], errors: [], orders },
  }))
  await page.route(`**/api/generations/${generationId}`, route => route.fulfill({ json: {
    generation: { id: generationId, status: 'completed' }, checkoutAvailable: true, orders,
    previews: [{ id: previewId, styleName: 'Chibi', previewUrl: '/art/previews/chibi.png' }],
  } }))
  await page.goto(`/create/results?generationId=${generationId}`)
  await page.getByRole('link', { name: 'Review your selection' }).click()
  await expect(page.getByRole('radio', { name: /デラックス.*1,480/ })).toBeChecked()
  await page.getByRole('radio', { name: /ベーシック.*500/ }).check()
})

test('waits for payment confirmation and then shows sticker progress', async ({ page }) => {
  let confirmed = false
  await page.route(`**/api/generations/${generationId}/results`, route => route.fulfill({
    json: {
      status: confirmed ? 'processing' : 'completed',
      packs: [],
      errors: [],
      totalStickersPerPack: 10,
      orders: [{ ...packOrder, purchaseStatus: confirmed ? 'paid' : 'pending', jobStatus: confirmed ? 'queued' : undefined }],
    },
  }))
  await page.goto(resultsUrl)
  await expect(page.getByRole('heading', { name: 'Confirming your payment' })).toBeVisible()
  confirmed = true
  await expect(page.getByRole('heading', { name: 'Making your stickers' })).toBeVisible()
})

test('retries a purchased pack without reopening checkout', async ({ page }) => {
  let retrying = false
  await page.route(`**/api/generations/${generationId}/results`, route => route.fulfill({
    json: {
      status: retrying ? 'processing' : 'failed',
      packs: [],
      errors: [],
      totalStickersPerPack: 10,
      orders: [{ ...packOrder, purchaseStatus: 'paid', jobStatus: retrying ? 'queued' : 'failed', canRetry: !retrying }],
    },
  }))
  await page.route('**/api/generate/packs', route => {
    expect(route.request().postDataJSON()).toEqual({ generationId, previewId })
    retrying = true
    return route.fulfill({ status: 202, json: { generationId } })
  })
  await page.goto(resultsUrl)
  await expect(page.getByRole('heading', { name: 'Chibi pack needs another try' })).toBeVisible()
  await expect(page.getByText('order-1', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Retry purchased pack' }).click()
  await expect(page.getByRole('heading', { name: 'Making your stickers' })).toBeVisible()
})

test('a paid checkout return preserves the selection when sign-in has expired', async ({ page }) => {
  await page.route(`**/api/generations/${generationId}/results`, route => route.fulfill({ status: 401, json: { code: 'NO_SESSION' } }))
  await page.goto(resultsUrl)
  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/login\?next=/)
  expect(new URL(page.url()).searchParams.get('next')).toBe(resultsUrl)
})

test('an exhausted retry offers a private email instead of another checkout', async ({ page }) => {
  await page.route(`**/api/generations/${generationId}/results`, route => route.fulfill({
    json: {
      status: 'failed', packs: [], errors: [], totalStickersPerPack: 10,
      orders: [{ ...packOrder, purchaseStatus: 'paid', jobStatus: 'failed', canRetry: false, supportEmail: 'help@example.com' }],
    },
  }))
  await page.goto(resultsUrl)
  await expect(page.getByRole('link', { name: /email support/i })).toHaveAttribute('href', /^mailto:help@example.com\?subject=.*order-1/)
  await expect(page.getByRole('button', { name: /retry purchased|buy 10/i })).toHaveCount(0)
})

test('the publishing guide follows the selected product without replacing the checkout tab', async ({ page }) => {
  await page.route(`**/api/generations/${generationId}`, route => route.fulfill({ json: {
    generation: { id: generationId, status: 'completed' },
    checkoutAvailable: true,
    previews: [{ id: previewId, styleName: 'Chibi', previewUrl: '/art/previews/chibi.png' }],
  } }))
  await page.goto('/create/styles?generationId=' + generationId)
  const guide = page.getByRole('main').getByRole('link', { name: 'How it works' })
  await expect(guide).toHaveAttribute('target', '_blank')
  await expect(guide).toHaveAttribute('href', '/publish')
  await page.getByRole('radio', { name: /Animated/ }).check()
  await expect(guide).toHaveAttribute('href', '/publish?path=animated')
})
