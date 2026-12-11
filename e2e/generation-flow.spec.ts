import { test, expect, Page } from '@playwright/test'

const MOCK_GENERATION_ID = 'test-gen-id-12345'

const mockPreviews = [
  {
    id: 'preview-1',
    styleName: 'Chibi',
    fidelityLevel: 'chibi',
    description: 'Cute chibi style stickers',
    previewUrl: 'https://test.supabase.co/storage/v1/object/public/stickers/previews/chibi.png',
  },
  {
    id: 'preview-2',
    styleName: 'Minimalist',
    fidelityLevel: 'minimalist',
    description: 'Clean minimalist style stickers',
    previewUrl: 'https://test.supabase.co/storage/v1/object/public/stickers/previews/minimalist.png',
  },
  {
    id: 'preview-3',
    styleName: 'Abstract',
    fidelityLevel: 'abstract',
    description: 'Artistic abstract style stickers',
    previewUrl: 'https://test.supabase.co/storage/v1/object/public/stickers/previews/abstract.png',
  },
  {
    id: 'preview-4',
    styleName: 'High Fidelity',
    fidelityLevel: 'high-fidelity',
    description: 'Detailed high fidelity stickers',
    previewUrl: 'https://test.supabase.co/storage/v1/object/public/stickers/previews/high-fidelity.png',
  },
  {
    id: 'preview-5',
    styleName: 'Retro',
    fidelityLevel: 'retro',
    description: 'Nostalgic retro style stickers',
    previewUrl: 'https://test.supabase.co/storage/v1/object/public/stickers/previews/retro.png',
  },
]

async function mockSessionApi(page: Page, overrides: Record<string, unknown> = {}) {
  await page.route('**/api/session', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          sessionId: 'test-session-id',
          generationCount: 2,
          remainingGenerations: 8,
          maxGenerations: 10,
          history: [],
          ...overrides,
        },
      }),
    })
  })
}

async function mockGenerationApi(page: Page, overrides: Record<string, unknown> = {}) {
  await page.route(`**/api/generations/${MOCK_GENERATION_ID}`, (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        generation: {
          id: MOCK_GENERATION_ID,
          status: 'completed',
          language: 'en',
          createdAt: '2026-01-15T10:00:00Z',
        },
        previews: mockPreviews,
        checkoutAvailable: true,
        ...overrides,
      }),
    })
  })
}

test.describe('Choose a sticker style', () => {
  const stylesUrl = `/create/styles?generationId=${MOCK_GENERATION_ID}`

  test.beforeEach(async ({ page }) => {
    await mockSessionApi(page)
    await mockGenerationApi(page)
  })

  test('prompts the visitor to start over without a generation', async ({ page }) => {
    await page.goto('/create/styles')
    await expect(page.getByRole('heading', { name: 'No generation ID provided' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Back to Create' })).toBeVisible()
  })

  test('shows five free previews and requires exactly one style for checkout', async ({ page }) => {
    await page.goto(stylesUrl)
    const choices = page.getByRole('radio')
    const checkout = page.getByRole('button', { name: 'Buy 10 stickers · $9.99' })
    await expect(choices).toHaveCount(5)
    await expect(checkout).toBeDisabled()
    await choices.nth(0).click()
    await expect(choices.nth(0)).toBeChecked()
    await choices.nth(1).click()
    await expect(choices.nth(0)).not.toBeChecked()
    await expect(choices.nth(1)).toBeChecked()
    await expect(checkout).toBeEnabled()
  })

  test('shows previews and access to purchased work when checkout is unavailable', async ({ page }) => {
    await mockGenerationApi(page, {
      checkoutAvailable: false,
      orders: [{ previewId: 'preview-2', purchaseStatus: 'paid' }],
    })
    await page.goto(stylesUrl)
    await page.getByRole('radio', { name: 'Chibi style' }).click()
    await expect(page.getByText('Pack purchases are temporarily unavailable.', { exact: false })).toBeVisible()
    await expect(page.getByRole('button', { name: /buy 10 stickers/i })).toHaveCount(0)
    await page.getByRole('radio', { name: 'Minimalist style' }).click()
    await expect(page.getByRole('button', { name: 'View your pack' })).toBeEnabled()
  })

  test('preserves the chosen style through sign-in', async ({ page }) => {
    await page.route('**/api/stripe/checkout', route => route.fulfill({
      status: 401,
      json: { code: 'AUTH_REQUIRED', error: 'Sign in to continue' },
    }))
    await page.goto(stylesUrl)
    await page.getByRole('radio', { name: 'Minimalist style' }).click()
    await page.getByRole('button', { name: 'Buy 10 stickers · $9.99' }).click()
    await expect(page).toHaveURL(/\/login\?next=/)
    const next = new URL(page.url()).searchParams.get('next')
    expect(next).toBe(stylesUrl + '&selected=preview-2')
    await page.goto(next!)
    await expect(page.getByRole('radio', { name: 'Minimalist style' })).toBeChecked()
  })

  test('opens checkout directly for the chosen style and restores it on cancel', async ({ page }) => {
    await page.route('**/api/stripe/checkout', route => {
      expect(route.request().postDataJSON()).toEqual({
        generationId: MOCK_GENERATION_ID,
        previewId: 'preview-2',
      })
      return route.fulfill({ json: { url: stylesUrl + '&selected=preview-2&checkout=canceled' } })
    })
    await page.goto(stylesUrl)
    await page.getByRole('radio', { name: 'Minimalist style' }).click()
    await page.getByRole('button', { name: 'Buy 10 stickers · $9.99' }).click()
    await expect(page.getByRole('status')).toContainText('Checkout canceled')
    await expect(page.getByRole('radio', { name: 'Minimalist style' })).toBeChecked()
  })
})
