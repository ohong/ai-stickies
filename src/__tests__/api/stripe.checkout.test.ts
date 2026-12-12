import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/stripe/checkout/route'
import { getUser } from '@/src/lib/services/auth.service'
import { getPackOrders } from '@/src/lib/services/pack-orders.service'
import { getStripe } from '@/src/lib/stripe/client'
import { createAdminClient } from '@/src/lib/supabase/admin'

vi.mock('@/src/lib/stripe/client', () => ({ getStripe: vi.fn() }))

const generationId = '2e095dcc-60fc-41b8-b47b-2d821e0f7e73'
const previewId = '411de200-db6b-4d73-9e29-c39091c3ae50'
const orderId = '78c66544-d030-4cc7-9c73-9c63933235ea'
const checkoutUrl = 'https://checkout.stripe.com/test'

function request() {
  return new NextRequest('http://localhost:3000/api/stripe/checkout', {
    method: 'POST',
    body: JSON.stringify({ generationId, previewId }),
  })
}

const create = vi.fn()
const retrieve = vi.fn()
const rpc = vi.fn()
const lookup = vi.fn()

describe('POST /api/stripe/checkout', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fixture')
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_fixture')
    vi.stubEnv('STRIPE_STICKER_PACK_PRICE_ID', 'price_fixture')
    vi.stubEnv('VERCEL_ENV', '')
    vi.stubEnv('NEXT_PUBLIC_EMAIL_SIGN_IN', 'code')
    vi.mocked(getUser).mockResolvedValue({ id: 'user-1', email: 'buyer@example.com' } as NonNullable<Awaited<ReturnType<typeof getUser>>>)
    vi.mocked(getStripe).mockReturnValue({
      checkout: { sessions: { create, retrieve } },
    } as unknown as ReturnType<typeof getStripe>)
    rpc.mockResolvedValueOnce({ data: orderId, error: null }).mockResolvedValue({ error: null })
    lookup.mockResolvedValue({ data: { stripe_session_id: null, paid_at: null } })
    vi.mocked(createAdminClient).mockReturnValue({
      rpc,
      from: () => ({ select: () => ({ eq: () => ({ single: () => ({ throwOnError: lookup }) }) }) }),
    } as unknown as ReturnType<typeof createAdminClient>)
    create.mockResolvedValue({ id: 'cs_test_1', url: checkoutUrl, currency: 'usd', amount_total: 999 })
  })

  afterEach(() => vi.unstubAllEnvs())

  it('does not open a sale if a buyer cannot sign back in', async () => {
    vi.stubEnv('NEXT_PUBLIC_EMAIL_SIGN_IN', 'off')
    expect((await POST(request())).status).toBe(503)
    expect(getStripe).not.toHaveBeenCalled()
  })

  it('rejects sandbox checkout credentials on production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    expect((await POST(request())).status).toBe(503)
    expect(getStripe).not.toHaveBeenCalled()
  })

  it('reserves and binds checkout for the chosen generation and style', async () => {
    const response = await POST(request())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ url: checkoutUrl })
    expect(rpc).toHaveBeenNthCalledWith(1, 'reserve_sticker_pack_order', {
      p_generation: generationId, p_preview: previewId, p_user: 'user-1',
    })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      metadata: { app: 'ai-stickies', order_id: orderId },
      line_items: [{ price: 'price_fixture', quantity: 1 }],
    }), { idempotencyKey: `ai-stickies-order-${orderId}-initial` })
    expect(rpc).toHaveBeenNthCalledWith(2, 'bind_sticker_pack_checkout', {
      p_order: orderId, p_checkout: 'cs_test_1', p_previous_checkout: null,
    })
  })

  it('can recover an unbound session after the visitor changes languages', async () => {
    rpc.mockResolvedValueOnce({ error: { message: 'bind timeout' } })
      .mockResolvedValueOnce({ data: orderId, error: null })

    const first = request()
    first.cookies.set('stickies-language', 'zh-TW')
    expect((await POST(first)).status).toBe(500)
    const retry = request()
    retry.cookies.set('stickies-language', 'ja')
    expect((await POST(retry)).status).toBe(200)
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0])
  })

  it('reuses open checkout when the buyer comes back from canceling', async () => {
    lookup.mockResolvedValue({ data: { stripe_session_id: 'cs_test_open', paid_at: null } })
    retrieve.mockResolvedValue({ status: 'open', url: checkoutUrl })

    const response = await POST(request())

    expect(await response.json()).toEqual({ url: checkoutUrl })
    expect(create).not.toHaveBeenCalled()
  })

  it.each([
    { result: 'paid', session: { payment_status: 'paid' } },
    { result: 'pending', session: { payment_status: 'unpaid', payment_intent: { status: 'processing' } } },
    { result: 'unpaid', session: { payment_status: 'unpaid', payment_intent: { status: 'requires_payment_method' } } },
    { result: 'open', session: { status: 'open', payment_status: 'unpaid' } },
    { result: 'unknown', session: { payment_status: 'paid', amount_total: 899 } },
    { result: 'unknown', session: { payment_status: 'paid', livemode: true } },
    { result: 'unknown', session: { payment_status: 'paid', metadata: { app: 'other' } } },
  ])('recovers a bound checkout as $result from Stripe before webhook delivery', async ({ result, session }) => {
    vi.stubEnv('NEXT_PUBLIC_EMAIL_SIGN_IN', 'off')
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', '')
    const db = {
      rpc, from: () => db, select: () => db, eq: () => db, returns: () => db,
      throwOnError: async () => ({ data: [{
        id: orderId, stripe_session_id: 'cs_test_1', preview_id: previewId, paid_at: null,
        generation_jobs: null, style_previews: { style_name: 'Chibi' },
      }] }),
    }
    vi.mocked(createAdminClient).mockReturnValue(db as unknown as ReturnType<typeof createAdminClient>)
    retrieve.mockResolvedValue({
      id: 'cs_test_1', mode: 'payment', amount_total: 999, currency: 'usd', status: 'complete', livemode: false,
      metadata: { app: 'ai-stickies', order_id: orderId }, ...session,
    })
    const [order] = await getPackOrders(generationId, 'user-1')
    expect(order.purchaseStatus).toBe(result)
    if (result === 'paid') {
      expect(order.jobStatus).toBe('queued')
      expect(rpc).toHaveBeenCalledWith('fulfill_sticker_pack_order', { p_order: orderId, p_checkout: 'cs_test_1' })
    } else {
      expect(rpc).not.toHaveBeenCalled()
    }
    expect(create).not.toHaveBeenCalled()
  })

  it('allows a replacement session when Stripe confirms the previous one expired', async () => {
    lookup.mockResolvedValue({ data: { stripe_session_id: 'cs_test_expired', paid_at: null } })
    retrieve.mockResolvedValue({ status: 'expired', url: null })

    const response = await POST(request())

    expect(response.status).toBe(200)
    expect(create).toHaveBeenCalledWith(expect.any(Object), {
      idempotencyKey: `ai-stickies-order-${orderId}-cs_test_expired`,
    })
    expect(rpc).toHaveBeenNthCalledWith(2, 'bind_sticker_pack_checkout', {
      p_order: orderId, p_checkout: 'cs_test_1', p_previous_checkout: 'cs_test_expired',
    })
  })
})
