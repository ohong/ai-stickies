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

const personal = { product: 'personal', amount: 399, currency: 'usd' }
const legacy = { product: 'legacy', amount: 999, currency: 'usd' }
const failedIntent = {
  id: 'pi_1', status: 'requires_payment_method', amount_received: 0,
  latest_charge: { status: 'failed', payment_intent: 'pi_1' },
}
const sessionDetails = {
  currency: 'usd', amount_total: 399, mode: 'payment', livemode: false,
  metadata: { app: 'ai-stickies', order_id: orderId, product: 'personal' },
}

function request(extra: object = { product: 'personal', locale: 'en' }) {
  return new NextRequest('http://localhost:3000/api/stripe/checkout', {
    method: 'POST',
    body: JSON.stringify({ generationId, previewId, ...extra }),
  })
}

const create = vi.fn()
const retrieve = vi.fn()
const rpc = vi.fn()
const lookup = vi.fn()

describe('POST /api/stripe/checkout', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('IMAGE_PROVIDER', 'nano-banana-3')
    vi.stubEnv('FAL_API_KEY', 'fixture')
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
    lookup.mockResolvedValue({ data: { ...personal, stripe_session_id: null, paid_at: null } })
    vi.mocked(createAdminClient).mockReturnValue({
      rpc,
      from: () => ({ select: () => ({ eq: () => ({ single: () => ({ throwOnError: lookup }) }) }) }),
    } as unknown as ReturnType<typeof createAdminClient>)
    create.mockResolvedValue({ id: 'cs_test_1', url: checkoutUrl, ...sessionDetails })
  })

  afterEach(() => vi.unstubAllEnvs())

  it('requires sign-in before reserving an order', async () => {
    vi.mocked(getUser).mockResolvedValue(null)
    expect((await POST(request())).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('will not take payment from an anonymous Supabase identity', async () => {
    vi.mocked(getUser).mockResolvedValue({ id: 'guest', is_anonymous: true } as NonNullable<Awaited<ReturnType<typeof getUser>>>)
    expect((await POST(request())).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('blocks checkout before reserving capacity without the configured image credentials', async () => {
    vi.stubEnv('FAL_API_KEY', '  ')
    expect((await POST(request())).status).toBe(503)
    vi.stubEnv('IMAGE_PROVIDER', 'runway')
    vi.stubEnv('RUNWAY_API_KEY', 'fixture')
    vi.stubEnv('RUNWAY_IMAGE_ROUTER_ID', '')
    expect((await POST(request())).status).toBe(503)
    expect(rpc).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it('withholds the payment link when an order depends on an unavailable provider', async () => {
    vi.stubEnv('RUNWAY_API_KEY', '')
    lookup.mockResolvedValue({ data: { ...personal, image_provider: 'runway', stripe_session_id: 'cs_test_1' } })
    retrieve.mockResolvedValue({ ...sessionDetails, id: 'cs_test_1', url: checkoutUrl, status: 'open' })
    const response = await POST(request({ resume: true }))
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ code: 'CHECKOUT_UNAVAILABLE' })
    expect(create).not.toHaveBeenCalled()
  })

  it('rejects invalid products and exhausted capacity before creating a session', async () => {
    expect((await POST(request({ product: 'legacy', locale: 'ja' }))).status).toBe(400)
    expect((await POST(request({ product: 'personal', locale: ['ja'] }))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockReset().mockResolvedValueOnce({ error: { message: 'DAILY_BUDGET' } })
    expect((await POST(request())).status).toBe(429)
    expect(create).not.toHaveBeenCalled()
  })

  it.each([
    ['personal', 'ja', 'jpy', 500], ['animated', 'ja', 'jpy', 900], ['deluxe', 'ja', 'jpy', 1480],
    ['personal', 'zh-TW', 'twd', 9900], ['animated', 'zh-TW', 'twd', 17900], ['deluxe', 'zh-TW', 'twd', 24900],
    ['personal', 'th', 'usd', 399], ['animated', 'en', 'usd', 699], ['deluxe', 'en', 'usd', 999],
  ])('prices %s in %s from the catalog even with a forged amount', async (product, locale, currency, amount) => {
    vi.stubEnv('STRIPE_STICKER_PACK_PRICE_ID', '')
    lookup.mockResolvedValue({ data: { product, amount, currency, stripe_session_id: null, checkout_locale: locale } })
    create.mockResolvedValue({
      ...sessionDetails, id: 'cs_test_1', url: checkoutUrl, currency, amount_total: amount,
      metadata: { ...sessionDetails.metadata, product },
    })
    expect((await POST(request({ product, locale, amount: 1, currency: 'eur' }))).status).toBe(200)
    expect(create.mock.calls[0][0].locale).toBe(locale)
    expect(new URL(create.mock.calls[0][0].cancel_url).searchParams.get('locale')).toBe(locale)
    expect(create.mock.calls[0][0].line_items[0].price_data).toMatchObject({ unit_amount: amount, currency })
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_amount: amount, p_currency: currency, p_product: product })
  })

  it('resumes a pending legacy checkout without upgrading it to Deluxe', async () => {
    lookup.mockResolvedValue({ data: { ...legacy, stripe_session_id: 'cs_test_open' } })
    retrieve.mockResolvedValue({
      ...sessionDetails, id: 'cs_test_open', status: 'open', amount_total: 999, url: checkoutUrl,
      metadata: { app: 'ai-stickies', order_id: orderId },
    })
    rpc.mockResolvedValue({ data: orderId })
    expect((await POST(request({ product: 'deluxe', locale: 'en' }))).status).toBe(409)
    expect((await POST(request({ resume: true }))).status).toBe(200)
    expect(create).not.toHaveBeenCalled()
  })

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
      p_generation: generationId, p_preview: previewId, p_user: 'user-1', p_provider: 'nano-banana-3', p_locale: 'en', p_amount: 399, p_currency: 'usd', p_product: 'personal',
    })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      metadata: sessionDetails.metadata,
      line_items: [{ price_data: expect.objectContaining({ currency: 'usd', unit_amount: 399 }), quantity: 1 }],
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
    lookup.mockResolvedValue({ data: { ...personal, stripe_session_id: 'cs_test_open', paid_at: null } })
    retrieve.mockResolvedValue({ ...sessionDetails, id: 'cs_test_open', status: 'open', url: checkoutUrl })

    const response = await POST(request())

    expect(await response.json()).toEqual({ url: checkoutUrl })
    expect(create).not.toHaveBeenCalled()
  })

  it.each([
    { result: 'paid', session: { payment_status: 'paid' } },
    { result: 'pending', session: { payment_status: 'unpaid', payment_intent: { status: 'processing' } } },
    { result: 'pending', session: { payment_status: 'unpaid', payment_intent: { status: 'requires_payment_method' } } },
    { result: 'unpaid', session: { payment_status: 'unpaid', payment_intent: failedIntent } },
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
        ...legacy, id: orderId, stripe_session_id: 'cs_test_1', preview_id: previewId, paid_at: null,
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
      expect(rpc).toHaveBeenCalledWith('fulfill_sticker_pack_order', { p_order: orderId, p_checkout: 'cs_test_1', p_product: 'legacy', p_amount: 999, p_currency: 'usd' })
    } else {
      expect(rpc).not.toHaveBeenCalled()
    }
    expect(create).not.toHaveBeenCalled()
  })

  it('recovers a missed refund for a previously paid order and hides stale retry actions', async () => {
    const db = {
      rpc, from: () => db, select: () => db, eq: () => db, returns: () => db,
      throwOnError: async () => ({ data: [{
        ...personal, id: orderId, stripe_session_id: 'cs_test_1', preview_id: previewId, paid_at: '2026-12-01',
        generation_jobs: { status: 'failed', requires_support: false }, style_previews: { style_name: 'Portrait' },
      }] }),
    }
    vi.mocked(createAdminClient).mockReturnValue(db as unknown as ReturnType<typeof createAdminClient>)
    const charge = {
      id: 'ch_1', payment_intent: 'pi_1', refunded: true, amount: 399, amount_refunded: 399, currency: 'usd', livemode: false,
    }
    retrieve.mockResolvedValue({
      ...sessionDetails, id: 'cs_test_1', payment_status: 'paid', payment_intent: { id: 'pi_1', latest_charge: charge },
    })
    vi.mocked(getStripe).mockReturnValue({
      checkout: { sessions: { retrieve } },
      refunds: { list: () => [{ status: 'succeeded', charge: 'ch_1', currency: 'usd', amount: 399 }] },
    } as unknown as ReturnType<typeof getStripe>)
    const [order] = await getPackOrders(generationId, 'user-1')
    expect(order.purchaseStatus).toBe('refunded')
    expect(order.canRetry).toBe(false)
    expect(order.jobStatus).toBeUndefined()
    expect(rpc).toHaveBeenCalledWith('fulfill_sticker_pack_order', expect.objectContaining({ p_refunded: true }))
  })

  it.each([failedIntent, { status: 'canceled', amount_received: 0 }])(
    'replaces a closed checkout after confirmed failure ($status)', async payment => {
      lookup.mockResolvedValue({ data: { ...personal, stripe_session_id: 'cs_failed' } })
      retrieve.mockResolvedValue({
        ...sessionDetails, id: 'cs_failed', status: 'complete', payment_status: 'unpaid',
        payment_intent: payment, url: null,
      })
      expect((await POST(request())).status).toBe(200)
      expect(retrieve).toHaveBeenCalledWith('cs_failed', { expand: ['payment_intent.latest_charge'] })
      expect(rpc).toHaveBeenNthCalledWith(2, 'reserve_sticker_pack_order', expect.objectContaining({
        p_expired_checkout: 'cs_failed', p_product: 'personal', p_amount: 399,
      }))
      expect(create).toHaveBeenCalledWith(expect.any(Object), {
        idempotencyKey: `ai-stickies-order-${orderId}-cs_failed`,
      })
    }
  )

  it.each([
    { payment_status: 'paid' },
    { payment_intent: { ...failedIntent, status: 'processing' } },
    { payment_intent: { ...failedIntent, status: 'succeeded' } },
    { payment_intent: { ...failedIntent, amount_received: 399 } },
    { payment_intent: { ...failedIntent, latest_charge: 'ch_1' } },
    { payment_intent: { ...failedIntent, latest_charge: { status: 'pending', payment_intent: 'pi_1' } } },
    { payment_intent: { ...failedIntent, latest_charge: { status: 'failed', payment_intent: 'pi_other' } } },
    { url: checkoutUrl },
  ])('keeps a second checkout closed for unsettled or paid sessions %#', async overrides => {
    lookup.mockResolvedValue({ data: { ...personal, stripe_session_id: 'cs_wait' } })
    retrieve.mockResolvedValue({
      ...sessionDetails, id: 'cs_wait', status: 'complete', payment_status: 'unpaid',
      payment_intent: failedIntent, url: null, ...overrides,
    })
    const response = await POST(request())
    expect(response.status).toBe(409)
    expect((await response.json()).code).toBe('PAYMENT_PENDING')
    expect(create).not.toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('rotates the reservation after a confirmed expiry when changing product', async () => {
    lookup.mockResolvedValue({ data: { ...legacy, stripe_session_id: 'cs_test_expired' } })
    retrieve.mockResolvedValue({
      ...sessionDetails, id: 'cs_test_expired', status: 'expired', amount_total: 999,
      metadata: { app: 'ai-stickies', order_id: orderId },
    })
    expect((await POST(request())).status).toBe(200)
    expect(rpc).toHaveBeenNthCalledWith(2, 'reserve_sticker_pack_order', expect.objectContaining({
      p_expired_checkout: 'cs_test_expired', p_product: 'personal', p_amount: 399,
    }))
    expect(rpc).toHaveBeenNthCalledWith(3, 'bind_sticker_pack_checkout', {
      p_order: orderId, p_checkout: 'cs_test_1', p_previous_checkout: null,
    })
  })

  it('allows a replacement session when Stripe confirms the previous one expired', async () => {
    lookup.mockResolvedValue({ data: { ...personal, stripe_session_id: 'cs_test_expired', paid_at: null } })
    retrieve.mockResolvedValue({ ...sessionDetails, id: 'cs_test_expired', status: 'expired', url: null })

    const response = await POST(request())

    expect(response.status).toBe(200)
    expect(create).toHaveBeenCalledWith(expect.any(Object), {
      idempotencyKey: `ai-stickies-order-${orderId}-cs_test_expired`,
    })
    expect(rpc).toHaveBeenNthCalledWith(2, 'reserve_sticker_pack_order', expect.objectContaining({ p_expired_checkout: 'cs_test_expired' }))
    expect(rpc).toHaveBeenNthCalledWith(3, 'bind_sticker_pack_checkout', {
      p_order: orderId, p_checkout: 'cs_test_1', p_previous_checkout: null,
    })
  })
})
