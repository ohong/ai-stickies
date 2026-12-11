import Stripe from 'stripe'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/stripe/webhook/route'
import { createAdminClient } from '@/src/lib/supabase/admin'

const orderId = '78c66544-d030-4cc7-9c73-9c63933235ea'
const webhookSecret = 'whsec_fixture'
const checkout = {
  id: 'cs_test_1',
  mode: 'payment',
  payment_status: 'paid',
  amount_total: 999,
  currency: 'usd',
  metadata: { app: 'ai-stickies', order_id: orderId },
}

function eventRequest(type: string, object: object, livemode = false) {
  const payload = JSON.stringify({ livemode, type, data: { object } })
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret })
  return new Request('http://localhost/api/stripe/webhook', {
    method: 'POST',
    body: payload,
    headers: { 'stripe-signature': signature },
  })
}

const rpc = vi.fn()

describe('POST /api/stripe/webhook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', webhookSecret)
    vi.stubEnv('VERCEL_ENV', '')
    rpc.mockResolvedValue({ data: null, error: null })
    vi.mocked(createAdminClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>)
  })

  afterEach(() => vi.unstubAllEnvs())

  it.each(['checkout.session.completed', 'checkout.session.async_payment_succeeded'])(
    'fulfills a verified paid order from %s', async (type) => {
      const response = await POST(eventRequest(type, checkout))

      expect(response.status).toBe(200)
      expect(rpc).toHaveBeenCalledWith('fulfill_sticker_pack_order', {
        p_order: orderId, p_checkout: checkout.id,
      })
    }
  )

  it('ignores incomplete payments and sessions for another app', async () => {
    expect((await POST(eventRequest('checkout.session.completed', { ...checkout, payment_status: 'unpaid' }))).status).toBe(200)
    expect((await POST(eventRequest('checkout.session.completed', { ...checkout, metadata: { purchase_type: 'pro_membership' } }))).status).toBe(200)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects a paid amount that differs from the sticker pack price', async () => {
    expect((await POST(eventRequest('checkout.session.completed', { ...checkout, amount_total: 998 }))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects sandbox events in production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    expect((await POST(eventRequest('checkout.session.completed', checkout))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
})
