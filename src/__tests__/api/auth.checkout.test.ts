import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/(auth)/auth/callback/route'
import { POST } from '@/app/(auth)/auth/verify/route'
import { createClient } from '@/src/lib/supabase/server'
import { attachGuestSession } from '@/src/lib/services/session.service'
import { isStripeCheckoutConfigured } from '@/src/lib/config'

vi.mock('@/src/lib/services/session.service', () => ({ attachGuestSession: vi.fn() }))
const exchange = vi.fn()
const verify = vi.fn()
const origin = 'http://localhost:3000'
const next = '/create/styles?generationId=123&selected=abc&product=animated&locale=zh-TW'
const callback = (path = next) => GET(new Request(origin + '/auth/callback?code=test&next=' + encodeURIComponent(path)))
const otp = () => POST(new Request(origin + '/auth/verify', {
  method: 'POST', headers: { origin, 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'checkout@example.com', token: '123456' }),
}))

describe('checkout sign-in', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('NEXT_PUBLIC_EMAIL_SIGN_IN', 'code')
    const success = { data: { user: { id: 'buyer' } }, error: null }
    verify.mockResolvedValue(success)
    exchange.mockResolvedValue(success)
    vi.mocked(createClient).mockResolvedValue({
      auth: { verifyOtp: verify, exchangeCodeForSession: exchange },
    } as unknown as Awaited<ReturnType<typeof createClient>>)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('returns to the exact selected product after attaching the guest session', async () => {
    vi.stubEnv('NEXT_PUBLIC_EMAIL_SIGN_IN', 'link')
    expect((await callback()).headers.get('location')).toBe(origin + next)
    expect(attachGuestSession).toHaveBeenCalledWith('buyer')
  })

  it('keeps the destination if the guest session needs another restore attempt', async () => {
    vi.mocked(attachGuestSession).mockRejectedValue(new Error('Merge temporarily unavailable'))
    const login = new URL((await callback()).headers.get('location')!)
    expect(login.searchParams.get('error')).toBe('restore')
    expect(login.searchParams.get('next')).toBe(next)
    expect(await (await otp()).json()).toEqual({ code: 'RESTORE_SESSION' })
  })

  it.each(['//other.test', '/\\other.test', '/x/..//other.test'])('ignores external return paths', async path => {
    expect((await callback(path)).headers.get('location')).toBe(origin + '/')
  })

  it('handles temporary authentication outages without merging a guest session', async () => {
    verify.mockRejectedValue(new Error('Offline'))
    exchange.mockRejectedValue(new Error('Offline'))
    expect((await otp()).status).toBe(503)
    expect((await callback()).headers.get('location')).toContain('error=connection')
    expect(attachGuestSession).not.toHaveBeenCalled()
  })

  it.each(['off', undefined])('disables email authentication and new payments in production with flag %s', async flag => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_EMAIL_SIGN_IN', flag)
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_live_fixture')
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_fixture')
    expect(isStripeCheckoutConfigured()).toBe(false)
    expect((await otp()).status).toBe(503)
    expect((await callback()).headers.get('location')).toContain('/login?next=')
    expect(createClient).not.toHaveBeenCalled()
  })
})
