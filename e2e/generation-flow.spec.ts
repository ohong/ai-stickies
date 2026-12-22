import sharp from 'sharp'
import { test, expect, Page } from '@playwright/test'

const MOCK_GENERATION_ID = 'test-gen-id-12345'

const mockPreviews = [
  {
    id: 'preview-1',
    styleName: 'Chibi',
    fidelityLevel: 'chibi',
    description: 'Cute chibi style stickers',
    previewUrl: '/art/previews/chibi.png',
  },
  {
    id: 'preview-2',
    styleName: 'Minimalist',
    fidelityLevel: 'minimalist',
    description: 'Clean minimalist style stickers',
    previewUrl: '/art/previews/minimalist.png',
  },
  {
    id: 'preview-3',
    styleName: 'Abstract',
    fidelityLevel: 'abstract',
    description: 'Artistic abstract style stickers',
    previewUrl: '/art/previews/abstract.png',
  },
  {
    id: 'preview-4',
    styleName: 'High Fidelity',
    fidelityLevel: 'high-fidelity',
    description: 'Detailed high fidelity stickers',
    previewUrl: '/art/previews/high.png',
  },
  {
    id: 'preview-5',
    styleName: 'Retro',
    fidelityLevel: 'retro',
    description: 'Nostalgic retro style stickers',
    previewUrl: '/art/previews/stylized.png',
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
    await expect(page.getByRole('heading', { name: 'Start with a photo' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Choose a photo' })).toBeVisible()
  })

  test('shows legacy preview sets and requires exactly one style for checkout', async ({ page }) => {
    await page.goto(stylesUrl)
    const choices = page.locator('input[name="sticker-style"]')
    const checkout = page.getByRole('button', { name: 'Buy 8 stickers · $3.99' })
    await expect(choices).toHaveCount(5)
    await expect(checkout).toBeDisabled()
    await choices.nth(0).click()
    await expect(choices.nth(0)).toBeChecked()
    await choices.nth(1).click()
    await expect(choices.nth(0)).not.toBeChecked()
    await expect(choices.nth(1)).toBeChecked()
    await expect(checkout).toBeEnabled()
  })

  test('a new portrait opens in the editor and preserves the Japanese quote after an English sign-in', async ({ page, context }) => {
    await mockGenerationApi(page, { previews: [mockPreviews[0]] })
    let attempt = 0
    await page.route('**/api/stripe/checkout', route => {
      expect(route.request().postDataJSON()).toEqual({
        generationId: MOCK_GENERATION_ID, previewId: 'preview-1', product: 'animated', locale: 'ja',
      })
      return ++attempt === 1
        ? route.fulfill({ status: 401, json: { code: 'AUTH_REQUIRED' } })
        : route.fulfill({ json: { url: stylesUrl + '&selected=preview-1&product=animated&locale=ja&checkout=canceled' } })
    })
    await page.goto('/ja')
    await page.goto(stylesUrl)
    await expect(page.getByRole('heading', { name: 'キャラクターができました' })).toBeVisible()
    await expect(page.getByRole('button', { name: '画像を保存' })).toBeEnabled()
    await expect(page.getByRole('radio')).toHaveCount(3)
    const animated = page.getByRole('radio', { name: /アニメーション/ })
    await animated.check()
    const pay = page.getByRole('button', { name: /^8枚セットを購入 · [¥￥]900$/ })
    await pay.click()
    await expect(page).toHaveURL(/\/login\?next=/)
    const target = new URL(page.url()).searchParams.get('next')!
    expect(target).toBe(stylesUrl + '&selected=preview-1&product=animated&locale=ja')
    await context.clearCookies()
    await page.goto(target)
    await expect(animated).toBeChecked()
    await pay.click()
    await expect(page.getByText(/お支払いをキャンセルしました/)).toBeVisible()
    await expect(animated).toBeChecked()
    expect(attempt).toBe(2)
  })

  test('a smaller pack is available after a Deluxe capacity rejection', async ({ page }) => {
    await mockGenerationApi(page, { previews: [mockPreviews[0]] })
    const attempts: string[] = []
    await page.route('**/api/stripe/checkout', route => {
      const { product, locale } = route.request().postDataJSON()
      attempts.push(product)
      expect(locale).toBe('zh-TW')
      return product === 'deluxe'
        ? route.fulfill({ status: 429, json: { code: 'DAILY_BUDGET' } })
        : route.fulfill({ json: { url: '/pricing' } })
    })
    await page.goto('/zh-TW')
    await page.goto(stylesUrl)
    await page.getByRole('radio', { name: /豪華款/ }).check()
    await page.getByRole('button', { name: '購買 24 張貼圖 · NT$249' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('尚未扣款')
    await page.getByRole('radio', { name: /個人款/ }).check()
    await page.getByRole('button', { name: '購買 8 張貼圖 · NT$99' }).click()
    await expect(page).toHaveURL(/\/pricing$/)
    expect(attempts).toEqual(['deluxe', 'personal'])
  })

  test('an open ten-sticker checkout keeps its original currency and offer', async ({ page }) => {
    await mockGenerationApi(page, {
      previews: [mockPreviews[0]],
      orders: [{ previewId: 'preview-1', product: 'legacy', amount: 999, currency: 'usd',
        stickerCount: 10, isBound: true, purchaseStatus: 'open' }],
    })
    await page.route('**/api/stripe/checkout', route => {
      expect(route.request().postDataJSON()).toEqual({
        generationId: MOCK_GENERATION_ID, previewId: 'preview-1', resume: true,
      })
      return route.fulfill({ json: { url: '/pricing' } })
    })
    await page.goto(stylesUrl)
    await expect(page.getByRole('radio')).toHaveCount(0)
    await expect(page.getByText(/10 stickers/)).toBeVisible()
    await page.getByRole('button', { name: 'Resume checkout · $9.99' }).click()
    await expect(page).toHaveURL(/\/pricing$/)
  })

  test('a visible style can still be bought when the editor cannot fetch its bytes', async ({ page }) => {
    await page.route('**/art/previews/*.png', route =>
      route.request().resourceType() === 'fetch' ? route.abort() : route.continue()
    )
    await page.goto(stylesUrl)
    await page.getByRole('radio').first().check()
    await expect(page.getByRole('link', { name: 'Open original' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Buy 8 stickers · $3.99' })).toBeEnabled()
  })

  test('an older image can still be saved and purchased without browser canvas export', async ({page}) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.toBlob = function (callback) { callback(null) }
    })
    await page.goto(stylesUrl)
    await page.getByRole('radio').first().check()
    await expect(page.getByText('Editing is unavailable.', {exact:false})).toBeVisible()
    await expect(page.getByRole('button', { name: 'Buy 8 stickers · $3.99' })).toBeEnabled()
    const download = page.waitForEvent('download')
    await page.getByRole('button', {name:'Save image'}).click()
    const info = await sharp(await (await download).path()).metadata()
    expect(info.hasAlpha).toBe(true)
  })

  test('shows previews and access to purchased work when checkout is unavailable', async ({ page }) => {
    await mockGenerationApi(page, {
      checkoutAvailable: false,
      orders: [{ previewId: 'preview-2', purchaseStatus: 'paid' }],
    })
    await page.goto(stylesUrl)
    await page.getByRole('radio', { name: 'Chibi style' }).click()
    await expect(page.getByText('Pack purchases are temporarily unavailable.', { exact: false })).toBeVisible()
    await expect(page.getByRole('button', { name: /buy \d+ stickers/i })).toHaveCount(0)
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
    await page.getByRole('button', { name: 'Buy 8 stickers · $3.99' }).click()
    await expect(page).toHaveURL(/\/login\?next=/)
    const next = new URL(page.url()).searchParams.get('next')
    expect(next).toBe(stylesUrl + '&selected=preview-2&product=personal&locale=en')
    await page.goto(next!)
    await expect(page.getByRole('radio', { name: 'Minimalist style' })).toBeChecked()
  })

  test('opens checkout directly for the chosen style and restores it on cancel', async ({ page }) => {
    await page.route('**/api/stripe/checkout', route => {
      expect(route.request().postDataJSON()).toEqual({
        generationId: MOCK_GENERATION_ID,
        previewId: 'preview-2', product: 'personal', locale: 'en',
      })
      return route.fulfill({ json: { url: stylesUrl + '&selected=preview-2&checkout=canceled' } })
    })
    await page.goto(stylesUrl)
    await page.getByRole('radio', { name: 'Minimalist style' }).click()
    await page.getByRole('button', { name: 'Buy 8 stickers · $3.99' }).click()
    await expect(page.getByRole('status').filter({hasText: 'Checkout canceled'})).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Minimalist style' })).toBeChecked()
  })
})


test('sample captions are part of the PNG and clearing restores the original image', async ({ page }) => {
  await page.goto('/create/styles?example=garden')
  await expect(page.getByRole('radio')).toHaveCount(5)
  await expect(page.getByRole('button', { name: /Buy \d+ stickers/ })).toHaveCount(0)
  await page.getByRole('radio', { name: 'Chibi style' }).check()
  const initial = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save image' }).click()
  const baseline = await sharp(await (await initial).path()).raw().toBuffer()
  await page.getByText('Add a message').click()
  await page.getByRole('textbox', { name: 'Message' }).fill('晚安，明天見！')
  await page.getByRole('radio', { name: 'Minimalist style' }).check()
  await expect(page.getByText('Edit message')).toHaveCount(0)
  await page.getByRole('radio', { name: 'Chibi style' }).check()
  await expect(page.getByRole('textbox', { name: 'Message' })).toHaveValue('晚安，明天見！')
  const save = page.getByRole('button', { name: 'Save image' })
  const captioned = page.waitForEvent('download')
  await save.click()
  const file = await (await captioned).path()
  const meta = await sharp(file).metadata()
  expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['png', 370, 320, true])
  const letters = await sharp(file).extract({ top: 275, left: 0, width: 370, height: 35 }).extractChannel('alpha').raw().toBuffer()
  expect(letters.some(byte => byte > 200)).toBeTruthy()
  await page.getByRole('button', { name: 'Clear message' }).click()
  const original = page.waitForEvent('download')
  await save.click()
  const restored = sharp(await (await original).path())
  expect(await restored.metadata()).toMatchObject({width:370,height:320,hasAlpha:true})
  expect((await restored.raw().toBuffer()).equals(baseline)).toBe(true)
})

test('native share passes just the selected image, and cancel leaves Save available', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: (data: ShareData) => data.files?.length === 1 })
    Object.defineProperty(navigator, 'share', {
      value: async (data: ShareData) => {
        const file = data.files?.[0]
        document.body.dataset.shared = JSON.stringify({ fields: Object.keys(data), type: file?.type, name: file?.name, size: file?.size })
        throw new DOMException('User canceled', 'AbortError')
      },
    })
  })
  await page.goto('/create/styles?example=garden')
  await page.getByRole('radio', { name: 'Minimalist style' }).check()
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  const shared = JSON.parse((await page.locator('body').getAttribute('data-shared'))!)
  expect(shared).toMatchObject({ fields: ['files'], type: 'image/png', name: 'AI-Stickies-Minimalist.png' })
  expect(shared.size).toBeGreaterThan(1000)
  await expect(page.getByRole('button', { name: 'Save image' })).toBeEnabled()
  await expect(page.getByText('Sharing didn’t work.', { exact: false })).toHaveCount(0)
})

test('an embedded browser that blocks file sharing can still save a sticker', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async () => {} })
    Object.defineProperty(navigator, 'canShare', { value: () => { throw new Error('Unavailable') } })
  })
  await page.goto('/create/styles?example=garden')
  await expect(page.getByRole('button', { name: 'Save image' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0)
  const saved = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save image' }).click()
  expect((await sharp(await (await saved).path()).metadata()).hasAlpha).toBe(true)
  await expect(page.getByRole('link', { name: /open the image/i })).toHaveAttribute('href', /^blob:/)
})

test('the first preview stays usable while the others are drawing', async ({ page }) => {
  await mockGenerationApi(page, {
    generation: { id: MOCK_GENERATION_ID, status: 'processing' },
    previews: [mockPreviews[0]],
  })
  await page.goto(`/create/styles?generationId=${MOCK_GENERATION_ID}`)
  await expect(page.getByRole('status').filter({hasText: 'Drawing in progress…'})).toBeVisible()
  await page.getByRole('radio', { name: 'Chibi style' }).check()
  const saved = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save image' }).click()
  expect((await saved).suggestedFilename()).toBe('AI-Stickies-Chibi.png')
})

test('a paid pack in progress never blocks completed previews', async ({ page }) => {
  await mockGenerationApi(page, {
    generation: { id: MOCK_GENERATION_ID, status: 'processing', packStarted: true },
    orders: [{ previewId: 'preview-1', purchaseStatus: 'paid', jobStatus: 'running' }],
  })
  await page.goto(`/create/styles?generationId=${MOCK_GENERATION_ID}&selected=preview-1`)
  await expect(page.getByRole('button', { name: 'Save image' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'View your pack' })).toBeEnabled()
  await expect(page.getByText('Drawing in progress…')).toHaveCount(0)
})
