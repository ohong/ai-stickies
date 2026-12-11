import { test, expect, Page } from '@playwright/test'

async function mockSessionApi(
  page: Page,
  overrides: {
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
    const warning = page.getByText(/reached today.s preview limit/i)
      .or(page.getByText(/check back later/i))
    await expect(warning).toBeVisible({ timeout: 10000 })
  })

  test('generate button is disabled when no remaining generations', async ({ page }) => {
    await mockSessionApi(page, {
      remainingGenerations: 0,
      maxGenerations: 10,
      generationCount: 10,
    })
    await page.goto('/create')

    await expect(page.getByRole('button', { name: /preview my stickers/i })).toHaveCount(0)
  })

  test('generate button is disabled when an uploaded photo exists but no generations remain', async ({ page }) => {
    await mockSessionApi(page, {
      remainingGenerations: 0,
      maxGenerations: 10,
      generationCount: 10,
      latestUpload: {
        uploadId: 'restored-upload-id',
        previewUrl: 'https://test.supabase.co/storage/v1/object/sign/uploads/restored-photo.png?token=test',
        filename: 'restored-photo.png',
        sizeBytes: 1024,
      },
    })
    await page.goto('/create')

    const generateBtn = page.getByRole('button', { name: /preview my stickers/i })
    await expect(generateBtn).toBeDisabled({ timeout: 10000 })
  })

  test('upload dropzone is disabled when no remaining generations', async ({ page }) => {
    await mockSessionApi(page, {
      remainingGenerations: 0,
      maxGenerations: 10,
      generationCount: 10,
    })
    await page.goto('/create')

    // ImageUploader sets aria-disabled="true" when disabled
    const dropzone = page.getByRole('button', { name: /upload photo/i })
    await expect(dropzone).toHaveAttribute('aria-disabled', 'true', { timeout: 10000 })
  })

})
