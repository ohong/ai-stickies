import { test, expect, Page } from '@playwright/test'

const mockHistoryItems = [
  {
    generationId: 'gen-completed-1',
    createdAt: '2026-03-10T14:30:00Z',
    status: 'completed' as const,
    stage: 'previews',
    styleCount: 3,
    cover: '/art/previews/chibi.png',
  },
  {
    generationId: 'gen-completed-2',
    createdAt: '2026-03-09T09:15:00Z',
    status: 'completed' as const,
    stage: 'packs',
    styleCount: 5,
  },
]

async function mockSessionApi(
  page: Page,
  overrides: {
    remainingGenerations?: number
    maxGenerations?: number
    history?: typeof mockHistoryItems
  } = {}
) {
  await page.route('**/api/session?images=1', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          sessionId: 'test-session-id',
          generationCount: 2,
          remainingGenerations: overrides.remainingGenerations ?? 8,
          maxGenerations: overrides.maxGenerations ?? 10,
          history: overrides.history ?? mockHistoryItems,
        },
      }),
    })
  })
}

// ==========================================================================
// History Page
// ==========================================================================

test.describe('History Page', () => {
  test('shows "no history" state when empty', async ({ page }) => {
    await mockSessionApi(page, { history: [] })
    await page.goto('/history')

    const emptyState = page.getByText(/no stickers yet/i)
    await expect(emptyState).toBeVisible({ timeout: 10000 })

    // Shows a CTA to create stickers
    const createBtn = page.getByRole('link', { name: /create stickers/i })
    await expect(createBtn).toBeVisible()
  })

  test('reopens a delayed payment and recovers from a failed checkout through history', async ({ page }) => {
    const generationId = 'gen-checkout'
    await mockSessionApi(page, { history: [{ ...mockHistoryItems[0], generationId, stage: 'checkout', styleCount: 0 }] })
    let purchaseStatus = 'pending'
    await page.route(`**/api/generations/${generationId}/results`, route => route.fulfill({ json: {
      status: 'completed', packs: [], errors: [], totalStickersPerPack: 10,
      orders: [{ previewId: 'p1', orderId: 'order-id', styleName: 'Chibi', purchaseStatus }],
    } }))
    await page.goto('/history')
    await page.getByRole('link', { name: /check order status/i }).click()
    await expect(page.getByRole('heading', { name: 'Confirming your payment' })).toBeVisible()
    purchaseStatus = 'unpaid'
    await page.getByRole('button', { name: 'Check payment status' }).click()
    await expect(page.getByText(/Payment wasn’t completed/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Review your selection' })).toHaveAttribute('href', '/create/styles?generationId=gen-checkout&selected=p1')
  })

  test('shows generation history items when present', async ({ page }) => {
    await mockSessionApi(page, { history: mockHistoryItems })
    await page.goto('/history')

    const historyLinks = page.locator('a[href*="generationId"]')
    await expect(historyLinks).toHaveCount(2, { timeout: 10000 })
    await expect(historyLinks.first()).toHaveAttribute('href', '/create/styles?generationId=gen-completed-1')
    await expect(historyLinks.first().locator('img')).toHaveAttribute('src', '/art/previews/chibi.png')
    await expect(historyLinks.last()).toHaveAttribute('href', '/create/results?generationId=gen-completed-2')
  })

  test('each history item shows status badge', async ({ page }) => {
    await mockSessionApi(page, { history: mockHistoryItems })
    await page.goto('/history')

    // Completed badge should appear for each completed generation
    const completedBadges = page.getByText('Completed')
    await expect(completedBadges).toHaveCount(2, { timeout: 10000 })
  })

  test('each history item shows date', async ({ page }) => {
    await mockSessionApi(page, { history: mockHistoryItems })
    await page.goto('/history')

    // Wait for content to load
    await page.waitForLoadState('networkidle')

    // History items should show formatted dates
    // The formatDate function renders like "Mar 10, 02:30 PM"
    const historyItems = page.locator('a[href*="generationId"]')
    await expect(historyItems.first()).toBeVisible({ timeout: 10000 })

    // Check that date-like content is present in first item
    const firstItemText = await historyItems.first().textContent()
    expect(firstItemText).toBeTruthy()
    // Should contain month abbreviation
    expect(firstItemText!).toMatch(/\w{3}\s+\d+/)
  })

  test('each history item shows style count', async ({ page }) => {
    await mockSessionApi(page, { history: mockHistoryItems })
    await page.goto('/history')

    // First item has 3 styles, second has 5
    await expect(page.getByText(/3 styles/)).toBeVisible({ timeout: 10000 })
    await expect(page.getByText(/5 styles/)).toBeVisible()
  })

  test('shows expiry notice (24 hour)', async ({ page }) => {
    await mockSessionApi(page)
    await page.goto('/history')

    const expiryNotice = page.getByText(/24 hours/i)
    await expect(expiryNotice).toBeVisible({ timeout: 10000 })
  })

  test('has home navigation', async ({ page }) => {
    await mockSessionApi(page)
    await page.goto('/history')

    const backBtn = page.getByRole('link', { name: 'AI Stickies', exact: true })
    await expect(backBtn).toBeVisible({ timeout: 10000 })
  })

  test('shows page heading', async ({ page }) => {
    await mockSessionApi(page)
    await page.goto('/history')

    await expect(page.getByRole('heading', { name: /my stickers/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByText(/open a set/i)).toBeVisible()
  })
})
