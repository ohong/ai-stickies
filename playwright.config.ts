import { defineConfig, devices } from '@playwright/test'

// Both the runner and its app must use the same non-production LIFF fixture.
process.env.NEXT_PUBLIC_LINE_LIFF_ID ??= '1234567890-Fixture'
process.env.NEXT_PUBLIC_EMAIL_SIGN_IN ??= 'code'
const port = process.env.PLAYWRIGHT_PORT ?? '34183'
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 4 : undefined,
  reporter: 'html',
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'mobile-android',
      use: { ...devices['Pixel 5'] },
    },
  ],
  webServer: {
    env: {
      // Floating development tools cover the album actions on smaller phones.
      PLAYWRIGHT_TEST: '1',
      // Browser tests intercept session, upload and generation requests.
      NEXT_PUBLIC_SUPABASE_URL: 'https://placeholder.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'placeholder',
      SUPABASE_SECRET_KEY: 'placeholder',
      IMAGE_PROVIDER: 'nano-banana-3',
      FAL_API_KEY: 'placeholder',
      NEXT_PUBLIC_LINE_LIFF_ID: process.env.NEXT_PUBLIC_LINE_LIFF_ID,
      NEXT_PUBLIC_EMAIL_SIGN_IN: process.env.NEXT_PUBLIC_EMAIL_SIGN_IN,
    },
    command: `${process.env.CI ? 'bun run start' : 'bun run dev'} --port ${port}`,
    url: baseURL,
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === 'true',
  },
})
