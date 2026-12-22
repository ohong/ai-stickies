import { expect, test } from '@playwright/test'

const next = '/create/styles?generationId=123&selected=abc&product=animated&locale=ja'
const login = '/login?next=' + encodeURIComponent(next)

test('email code and magic link keep the complete checkout destination', async ({ page }) => {
  let callback: URL | undefined
  await page.route('**/auth/v1/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/otp')) callback = new URL(url.searchParams.get('redirect_to')!)
    return route.fulfill({ json: {} })
  })
  await page.route('**/auth/verify', route => route.fulfill({ json: { signedIn: true } }))
  await page.route('**/create/styles?**', route => route.fulfill({ contentType: 'text/html', body: 'Returned' }))
  await page.goto(login)
  await page.getByLabel('Email address').fill('checkout@example.com')
  await page.getByRole('button', { name: 'Send me a code' }).click()
  await expect(page.getByLabel('Email code')).toBeVisible()
  expect(callback?.pathname).toBe('/auth/callback')
  expect(callback?.searchParams.get('next')).toBe(next)
  await page.getByLabel('Email code').fill('１２３４５６')
  await page.getByRole('main').getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(next)
})

test('Thai sign-in handles rate limiting and keeps the selected pack', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'stickies-language', value: 'th', url: baseURL! }])
  await page.route('**/auth/v1/**', route => route.fulfill({ status: 429, json: { message: 'Rate limited' } }))
  await page.goto(login)
  await page.getByLabel('อีเมล').fill('checkout@example.com')
  await page.getByRole('button', { name: 'ส่งรหัสให้ฉัน' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('โปรดรอหนึ่งนาทีแล้วลองอีกครั้ง')
  expect(new URL(page.url()).searchParams.get('next')).toBe(next)
})

test('sticker recovery names the sign-in method without asking for another email', async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_EMAIL_SIGN_IN === 'off', 'Sign-in is disabled')
  await page.goto(login + '&error=restore')
  const method = process.env.NEXT_PUBLIC_EMAIL_SIGN_IN === 'code' ? 'code' : 'link'
  await expect(page.getByRole('main').getByRole('alert')).toContainText('without requesting a new ' + method)
  await expect(page.getByRole('button', { name: 'Restore my stickers' })).toBeVisible()
})
