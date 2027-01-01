import { test, expect, Page } from '@playwright/test'

async function mockSessionApi(
  page: Page,
  overrides: {
    signedIn?: boolean
    remainingGenerations?: number
    maxGenerations?: number
    generationCount?: number
    latestUpload?: {
      uploadId: string
      previewUrl: string
      filename: string
      sizeBytes: number
    } | null
  } = {}
) {
  const remaining = overrides.remainingGenerations ?? 8
  const max = overrides.maxGenerations ?? 10
  const count = overrides.generationCount ?? max - remaining

  await page.route('**/api/session', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          sessionId: 'test-session-id',
          signedIn: overrides.signedIn,
          generationCount: count,
          remainingGenerations: remaining,
          maxGenerations: max,
          history: [],
          latestUpload: overrides.latestUpload ?? null,
        },
      }),
    })
  })
}

test.describe('Rate Limiting - Exhausted Generations', () => {
  test('shows warning when no generations remaining', async ({ page }) => {
    await mockSessionApi(page, {
      remainingGenerations: 0,
      maxGenerations: 10,
      generationCount: 10,
    })
    await page.goto('/create')

    // Warning message about used all free generations
    const warning = page.getByText(/used today.s free previews/i)
      .or(page.getByText(/check back later/i))
    await expect(warning).toBeVisible({ timeout: 10000 })
  })

  test('generate button is hidden when no remaining generations', async ({ page }) => {
    await mockSessionApi(page, {
      remainingGenerations: 0,
      maxGenerations: 10,
      generationCount: 10,
    })
    await page.goto('/create')

    await expect(page.getByRole('button', { name: /preview my stickers/i })).toHaveCount(0)
  })

  test('can reuse a character after using the free portrait on a previous upload', async ({ page }) => {
    await mockSessionApi(page, {
      signedIn: true,
      remainingGenerations: 0,
      maxGenerations: 1,
      generationCount: 1,
      latestUpload: {
        uploadId: 'restored-upload-id',
        previewUrl: 'https://test.supabase.co/storage/v1/object/sign/uploads/restored-photo.png?token=test',
        filename: 'restored-photo.png',
        sizeBytes: 1024,
      },
    })
    await page.goto('/create')

    const generateBtn = page.getByRole('button', { name: /preview my stickers/i })
    await expect(page.getByText(/used today.s free previews/i)).toBeVisible()
    await expect(generateBtn).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Reuse a saved character' })).toHaveAttribute('href', '/characters')
  })

  test('upload dropzone is hidden when no remaining generations', async ({ page }) => {
    await mockSessionApi(page, {
      remainingGenerations: 0,
      maxGenerations: 10,
      generationCount: 10,
    })
    await page.goto('/create')

    await expect(page.getByText(/used today.s free previews/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /choose a photo/i })).toHaveCount(0)
  })

})

test('a quota used in a second tab can be rechecked after the reset', async ({ page }) => {
  let calls = 0
  await page.route('**/api/session', route => {
    calls++
    const remaining = calls === 2 ? 0 : 1
    return route.fulfill({ json: { success: true, data: {
      sessionId: 'same-session', history: [], generationCount: 10 - remaining,
      maxGenerations: 10, remainingGenerations: remaining,
    } } })
  })
  await page.route('**/api/upload', route => route.fulfill({
    status: 403, json: { error: 'No generations remaining in this session', code: 'PREVIEW_LIMIT' },
  }))
  await page.goto('/create')
  const pick = page.getByRole('button', { name: /choose a photo/i })
  await expect(pick).toBeEnabled()
  await page.locator('input[type=file]').setInputFiles('public/art/portrait.webp')
  await expect(page.getByText(/used today.s free previews/i)).toBeVisible()
  await page.getByRole('button', { name: 'Check again' }).click()
  await expect(pick).toBeEnabled()
})
