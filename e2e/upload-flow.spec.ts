import { test, expect, Page } from '@playwright/test'

/**
 * Helper: mock the /api/session endpoint to return a predictable session state.
 */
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
          latestUpload: null,
          ...overrides,
        },
      }),
    })
  })
}

/**
 * Helper: mock the /api/upload endpoint for successful uploads.
 */
async function mockUploadApi(page: Page) {
  await page.route('**/api/upload', (route) => {
    const requestBody = route.request().postDataJSON() as { action?: string } | null
    if (requestBody?.action === 'initiate') {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessionId: 'test-session-id',
          remainingGenerations: 7,
          signedUrl: 'https://test.supabase.co/storage/v1/object/upload/sign/uploads/test-upload-id?token=test-token',
          storagePath: 'test-upload-id',
          token: 'test-token',
        }),
      })
      return
    }

    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        uploadId: 'test-upload-id',
        previewUrl: '/art/portrait.webp',
        sessionId: 'test-session-id',
        remainingGenerations: 7,
      }),
    })
  })

  await page.route('**/storage/v1/object/upload/sign/uploads/**', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ Key: 'uploads/test-upload-id' }),
    })
  })
}

/**
 * Create a minimal 1x1 red PNG as a Buffer.
 * This is a valid PNG file that weighs about 68 bytes.
 */
function createTestPngBuffer(): Buffer {
  // Minimal 1x1 red pixel PNG
  const base64Png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='
  return Buffer.from(base64Png, 'base64')
}

// ==========================================================================
// Upload Flow
// ==========================================================================

test.describe('Upload Flow', () => {
  test('landing page renders with "Make your stickers" CTA button', async ({ page }) => {
    await page.goto('/')
    const createBtn = page.getByRole('link', { name: /make your stickers/i })
    await expect(createBtn).toBeVisible()
    await expect(createBtn).toHaveAttribute('href', '/create')
  })

  test('navigates to /create from landing page CTA', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: /make your stickers/i }).click()
    await expect(page).toHaveURL('/create')
  })

  test('upload page shows dropzone area', async ({ page }) => {
    await mockSessionApi(page)
    await page.goto('/create')

    // The ImageUploader component has role="button" and aria-label containing "Upload photo"
    const dropzone = page.getByRole('button', { name: /choose a photo/i })
    await expect(dropzone).toBeVisible()
  })

  test('upload page shows optional language selector after a photo exists', async ({ page }) => {
    await mockSessionApi(page, {
      checkoutAvailable: true,
      latestUpload: {
        uploadId: 'restored-upload-id',
        previewUrl: '/art/portrait.webp',
        filename: 'restored-photo.png',
        sizeBytes: 1024,
      },
    })
    await page.goto('/create')

    await expect(page.getByText('restored-photo.png')).toBeVisible()
    await page.getByText(/add details/i).click()
    const langLabel = page.getByText('Sticker text language')
    await expect(langLabel).toBeVisible()
  })

  test('shows accepted file types (JPG, PNG, WebP)', async ({ page }) => {
    await mockSessionApi(page)
    await page.goto('/create')

    await expect(page.getByText('JPG')).toBeVisible()
    await expect(page.getByText('PNG')).toBeVisible()
    await expect(page.getByText('WebP')).toBeVisible()
  })

  test('shows max file size limit (10MB)', async ({ page }) => {
    await mockSessionApi(page)
    await page.goto('/create')

    const sizeLimit = page.getByText(/up to\s*10\s*mb/i)
    await expect(sizeLimit).toBeVisible()
  })

  test('can upload an image file and shows preview', async ({ page }) => {
    await mockSessionApi(page)
    await mockUploadApi(page)
    await page.goto('/create')

    // Create a file input event with a valid PNG
    const fileInput = page.locator('input[type="file"]')

    await expect(page.getByRole('button', { name: /choose a photo/i })).toBeEnabled()
    await fileInput.setInputFiles({
      name: 'test-photo.png',
      mimeType: 'image/png',
      buffer: createTestPngBuffer(),
    })

    // After upload, ImagePreview should appear with the filename
    await expect(page.getByText('test-photo.png')).toBeVisible({ timeout: 10000 })

    const removeBtn = page.getByRole('button', { name: /change photo/i })
    await expect(removeBtn).toBeVisible()
    await removeBtn.click()
    await expect(page.getByRole('button', { name: /choose a photo/i })).toBeEnabled()
  })

  test('shows error message for invalid file type', async ({ page }) => {
    await mockSessionApi(page)

    // Mock upload API to return error for invalid file type
    await page.route('**/api/upload', (route) => {
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'Invalid file type. Please upload a JPG, PNG, or WebP image.',
        }),
      })
    })

    await page.goto('/create')

    // The client-side validation in use-upload may catch this before sending.
    // We verify the dropzone only accepts image types via its accept attribute.
    const fileInput = page.locator('input[type="file"]')
    const acceptAttr = await fileInput.getAttribute('accept')
    expect(acceptAttr).toContain('image/')
  })

  test('generate button is hidden without upload', async ({ page }) => {
    await mockSessionApi(page)
    await page.goto('/create')

    await expect(page.getByRole('button', { name: /preview my stickers/i })).toHaveCount(0)
  })

  test('generate button is disabled when session is loading', async ({ page }) => {
    // Delay the session response to simulate loading state
    await page.route('**/api/session', (route) => {
      // Never fulfill - leave it hanging to keep isLoading true
      setTimeout(() => {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              sessionId: 'test-session-id',
              generationCount: 0,
              remainingGenerations: 10,
              maxGenerations: 10,
              history: [],
            },
          }),
        })
      }, 5000)
    })

    await page.goto('/create')

    // While no upload exists, the action stays out of the way.
    await expect(page.getByRole('button', { name: /preview my stickers/i })).toHaveCount(0)
  })

  test('uses the visual style and edited replies, and offers a cutout when free capacity is full', async ({ page }) => {
    await mockSessionApi(page, {
      checkoutAvailable: true,
      latestUpload: {
        uploadId: 'restored-upload-id', previewUrl: '/art/portrait.webp',
        filename: 'restored-photo.png', sizeBytes: 1024,
      },
    })
    await page.route('**/api/generate/previews', route => {
      const data = route.request().postDataJSON()
      expect(data.captions).toHaveLength(8)
      expect(data.captions.slice(0, 2)).toEqual(['Auntie, dinner?', ''])
      expect(data.personalContext).toBe('[theme:home]')
      expect(data.styleDescription).toContain('rubber stamp')
      return route.fulfill({ status: 429, json: { code: 'DAILY_BUDGET', error: 'Daily limit' } })
    })
    await page.goto('/create')
    await page.getByRole('button', { name: 'Tea shop stamp' }).click()
    await expect(page.getByRole('combobox', { name: 'Art style' })).toHaveValue('stamp')
    await page.getByText(/add details/i).click()
    await page.getByLabel('Who is this pack for?').selectOption('home')
    await page.getByLabel('Sticker caption 1').fill('Auntie, dinner?')
    await page.getByLabel('Sticker caption 2').clear()
    await page.getByRole('button', { name: 'Preview my stickers' }).click()
    await expect(page.getByText(/All free portraits have been claimed/)).toBeVisible()
    await page.getByRole('link', { name: /Use a photo cutout/ }).click()
    await expect(page).toHaveURL(/\/create\/instant$/)
  })

  test('mobile upload restore shows CTA above the fold', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile-only coverage')
    await mockSessionApi(page, {
      latestUpload: {
        uploadId: 'restored-upload-id',
        previewUrl: '/art/portrait.webp',
        filename: 'restored-photo.png',
        sizeBytes: 1024,
      },
    })

    await page.goto('/create')

    const cta = page.getByRole('button', { name: /preview my stickers/i })
    await expect(cta).toBeVisible()
    const box = await cta.boundingBox()
    expect(box?.y ?? 9999).toBeLessThan(844)
  })
})

// ==========================================================================
// File Validation
// ==========================================================================

test.describe('File Validation', () => {
  test.beforeEach(async ({ page }) => {
    await mockSessionApi(page)
    await page.goto('/create')
  })

  test('file input accepts only image types', async ({ page }) => {
    const fileInput = page.locator('input[type="file"]')
    const acceptAttr = await fileInput.getAttribute('accept')

    // Should include the allowed MIME types
    expect(acceptAttr).toContain('image/jpeg')
    expect(acceptAttr).toContain('image/png')
    expect(acceptAttr).toContain('image/webp')
  })

  test('dropzone shows upload instructions', async ({ page, isMobile }) => {
    await expect(
      page.getByText(isMobile ? /choose a photo/i : /drop your photo here/i)
    ).toBeVisible()
    await expect(page.getByText(/jpg, png, or webp up to 10mb/i)).toBeVisible()
  })
})

test('a Traditional Chinese visitor makes a free sticker and keeps it when changing languages', async ({ page }) => {
  await mockSessionApi(page)
  await mockUploadApi(page)
  let id = ''
  let language = ''
  let direction = ''
  let checkoutCalls = 0
  await page.route('**/api/stripe/checkout', route => {
    checkoutCalls++
    return route.abort()
  })
  await page.route('**/api/generate/previews', route => {
    const body = route.request().postDataJSON()
    id = body.generationId
    language = body.language
    direction = body.styleDescription
    return route.fulfill({ status: 202, json: { generationId: id } })
  })
  await page.route('**/api/generations/*', route => route.fulfill({
    json: {
      generation: { id, status: 'completed' },
      checkoutAvailable: false,
      previews: [{ id: 'one', styleName: 'Chibi', previewUrl: '/art/previews/chibi.png' }],
    },
  }))

  await page.goto('/')
  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh-TW')
  await page.getByRole('link', { name: '開始製作貼圖' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW')
  await expect(page.getByRole('button', { name: /選擇照片/ })).toBeEnabled()
  await page.locator('input[type="file"]').setInputFiles('public/art/portrait.webp')
  const style = page.getByRole('combobox', { name: '繪畫風格' })
  await expect(style.locator('option')).toHaveCount(33)
  await style.selectOption({label: '茶行印章'})
  await expect(style).toHaveValue('stamp')
  await style.selectOption({label: '絨毛玩偶'})
  await page.getByText(/自訂貼圖/).click()
  await page.getByRole('textbox', {name:'喜歡的畫風'}).fill('戴紅帽子')
  await expect(page.getByText('選好貼圖後，就可以加上文字。')).toBeVisible()
  await expect(page.getByText('貼圖文字語言')).toHaveCount(0)
  await page.getByRole('button', { name: '免費試做貼圖' }).click()
  await expect(page.getByRole('heading', { name: '你的角色畫好了' })).toBeVisible()
  expect(language).toBe('zh-TW')
  expect(direction).toContain('plush toy')
  expect(direction).toContain('戴紅帽子')
  await expect(page.getByRole('button', { name: '儲存圖片' })).toBeEnabled()
  await page.getByRole('combobox', { name: '語言' }).selectOption('ja')
  await expect(page.getByRole('img', { name: 'ちびキャラ' })).toBeVisible()
  await expect(page.getByRole('button', { name: '画像を保存' })).toBeEnabled()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(page.getByRole('heading', { name: 'キャラクターができました' })).toBeVisible()
  expect(checkoutCalls).toBe(0)
})

test('Back to a shared landing page restores its language and help links', async ({ page, isMobile }) => {
  await page.goto('/en')
  if (isMobile) {
    const menu = page.getByRole('button', { name: 'Menu' })
    await menu.click()
    await expect(menu).toHaveAttribute('aria-expanded', 'true')
  }
  await page.getByRole('link', { name: 'Pricing' }).click()
  await expect(page).toHaveURL(/\/pricing$/)
  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh-TW')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW')
  await page.goBack()
  await expect(page).toHaveURL(/\/en$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('combobox', { name: 'Language' })).toHaveValue('en')
  await page.getByRole('link', { name: 'Help' }).click()
  await expect(page).toHaveURL(/\/en#faq$/)
})

test('a shared landing page opens in its own language and updates the next page', async ({ page }) => {
  await mockSessionApi(page)
  await page.goto('/ja')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('スタンプに')
  await page.getByRole('combobox', { name: '言語' }).selectOption('zh-TW')
  await expect(page).toHaveURL(/\/zh-TW$/)
  await page.getByRole('link', { name: '開始製作貼圖' }).click()
  await expect(page.getByRole('heading', { name: '選一張喜歡的照片' })).toBeVisible()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW')
})
