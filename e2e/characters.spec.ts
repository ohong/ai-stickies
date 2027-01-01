import { expect, test } from '@playwright/test'

test('character reuse follows account access independently of checkout', async ({ page }) => {
  await page.route('**/api/generations/*', route => {
    const id = route.request().url().split('/').at(-1)
    return route.fulfill({ json: {
      generation: { id, status: 'completed' },
      checkoutAvailable: false,
      canReuse: id === 'owner',
      previews: [{ id: 'one', styleName: 'Chibi', previewUrl: '/art/previews/chibi.png' }],
    } })
  })
  const reuse = page.getByRole('link', { name: 'Reuse this character' })
  await page.goto('/en')
  await page.goto('/create/styles?generationId=guest')
  await expect(page.getByText(/Pack purchases are temporarily unavailable/)).toBeVisible()
  await expect(reuse).toHaveCount(0)
  await page.goto('/create/styles?generationId=owner')
  await expect(reuse).toHaveAttribute('href', '/characters?selected=one')
})

test('reuse an existing portrait with Thai captions and retry an interrupted request', async ({ page }) => {
  const id = 'c148eff2-40bd-452a-ad7a-2876255bb73f'
  const attempts: Record<string, unknown>[] = []
  await page.route('**/api/characters*', route => route.fulfill({ json: {
    characters: [{ id, style: 'Chibi', previewUrl: '/art/portrait.webp', createdAt: '2026-11-01' }],
    hasMore: false,
  } }))
  await page.route('**/api/generate/previews', route => {
    const body = route.request().postDataJSON()
    attempts.push(body)
    if (attempts.length === 1) return route.abort()
    return route.fulfill({ status: 202, json: { generationId: body.generationId } })
  })
  await page.route('**/api/generations/*', route => route.fulfill({ json: {
    generation: {
      id: attempts[1].generationId, status: 'completed', language: attempts[1].language,
      replyPack: 'family', captions: attempts[1].captions,
    },
    checkoutAvailable: false,
    previews: [{ id, styleName: 'Chibi', previewUrl: '/art/previews/chibi.png' }],
  } }))
  await page.goto('/en')
  await page.goto('/characters')
  await page.getByRole('link', { name: /Chibi/ }).click()
  await expect(page).toHaveURL('/characters?selected=' + id)
  await page.getByRole('combobox', { name: 'Reply language' }).selectOption('th')
  await page.getByRole('combobox', { name: 'Who is this pack for?' }).selectOption('family')
  await expect(page.getByLabel('Sticker caption 2')).toHaveValue('กินข้าวยัง')
  await page.getByLabel('Sticker caption 1').fill('นิด ตื่นหรือยัง')
  await page.getByLabel('Sticker caption 3').fill('')
  const submit = page.getByRole('button', { name: 'Use this character' })
  await submit.click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Couldn’t start this set')
  await submit.click()
  await expect(page).toHaveURL(/\/create\/styles\?generationId=[a-f0-9-]+$/)
  expect(attempts).toHaveLength(2)
  expect(attempts[0]).toEqual(attempts[1])
  expect(attempts[1]).toMatchObject({
    sourcePreviewId: id, language: 'th', personalContext: '[theme:family]',
    captions: expect.arrayContaining(['นิด ตื่นหรือยัง', 'กินข้าวยัง']),
  })
  expect(attempts[1].captions).toHaveLength(8)
  expect(attempts[1]).not.toHaveProperty('uploadId')
  await page.getByRole('button', { name: 'Make 8 replies' }).click()
  const dialog = page.getByRole('dialog')
  const lang = dialog.getByRole('combobox', { name: 'Reply language' })
  await expect(lang).toHaveValue('th')
  await expect(dialog.getByRole('button', { name: 'Family' })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByRole('button', { name: 'Reply 3', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Reply 1 นิด ตื่นหรือยัง' }).click()
  await dialog.getByLabel('Reply text').fill('ตื่นแล้วนะ')
  await lang.selectOption('ja')
  await dialog.getByRole('button', { name: 'Daily replies' }).click()
  await lang.selectOption('th')
  await dialog.getByRole('button', { name: 'Family' }).click()
  await expect(dialog.getByRole('button', { name: 'Reply 1 ตื่นแล้วนะ' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Make 8 replies' }).click()
  await expect(dialog.getByRole('button', { name: 'Reply 1 ตื่นแล้วนะ' })).toBeVisible()
})

test('manual captions in an additional sticker language keep their text and blank slots', async ({ page }) => {
  await page.route('**/api/generations/*', route => route.fulfill({ json: {
    generation: { id: 'manual', status: 'completed', language: 'ko', captions: ['안녕', ''] },
    checkoutAvailable: false,
    previews: [{ id: 'one', styleName: 'Chibi', previewUrl: '/art/previews/chibi.png' }],
  } }))
  await page.goto('/en')
  await page.goto('/create/styles?generationId=manual')
  await page.getByRole('button', { name: 'Make 8 replies' }).click()
  await expect(page.getByRole('combobox', { name: 'Reply language' })).toHaveValue('ko')
  await expect(page.getByRole('button', { name: 'Reply 1 안녕' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reply 2', exact: true })).toBeVisible()
})

test('a signed-out visitor can return to the selected character after login', async ({ page }) => {
  const target = '/characters?selected=c148eff2-40bd-452a-ad7a-2876255bb73f'
  await page.route('**/api/characters*', route => route.fulfill({ status: 401, json: {} }))
  await page.goto('/en')
  await page.goto(target)
  await page.getByRole('link', { name: 'Sign in to see your characters' }).click()
  await expect(page).toHaveURL('/login?next=' + encodeURIComponent(target))
})
