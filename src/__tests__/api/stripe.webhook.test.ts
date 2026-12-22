import Stripe from 'stripe'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/stripe/webhook/route'
import { getStripe } from '@/src/lib/stripe/client'
import { createAdminClient } from '@/src/lib/supabase/admin'

vi.mock('@/src/lib/stripe/client', () => ({ getStripe: vi.fn() }))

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
const sessions = vi.fn()
const refunds = vi.fn()
const charge = { id: 'ch_1', payment_intent: 'pi_1', refunded: true, amount: 999, amount_refunded: 999, currency: 'usd', livemode: false }
const expanded = { ...checkout, livemode: false, payment_intent: { id: 'pi_1', latest_charge: charge } }
const settled = { status: 'succeeded', payment_intent: 'pi_1', charge: 'ch_1', currency: 'usd', amount: 999 }

describe('POST /api/stripe/webhook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', webhookSecret)
    vi.stubEnv('VERCEL_ENV', '')
    sessions.mockResolvedValue({ data: [expanded], has_more: false })
    refunds.mockReturnValue([settled])
    vi.mocked(getStripe).mockReturnValue({
      checkout: { sessions: { list: sessions, retrieve: vi.fn().mockResolvedValue(expanded) } }, refunds: { list: refunds },
    } as unknown as ReturnType<typeof getStripe>)
    rpc.mockResolvedValue({ data: null, error: null })
    vi.mocked(createAdminClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>)
  })

  afterEach(() => vi.unstubAllEnvs())

  it.each(['checkout.session.completed', 'checkout.session.async_payment_succeeded'])(
    'fulfills a verified paid order from %s', async (type) => {
      const response = await POST(eventRequest(type, checkout))

      expect(response.status).toBe(200)
      expect(rpc).toHaveBeenCalledWith('fulfill_sticker_pack_order', {
        p_order: orderId, p_checkout: checkout.id, p_product: 'legacy', p_currency: 'usd', p_amount: 999,
      })
    }
  )

  it('requires an exact product and currency match on regional payments', async () => {
    const paid = { ...checkout, currency: 'jpy', amount_total: 900, metadata: { ...checkout.metadata, product: 'animated' } }
    expect((await POST(eventRequest('checkout.session.completed', { ...paid, currency: 'usd' }))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
    expect((await POST(eventRequest('checkout.session.completed', paid))).status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('fulfill_sticker_pack_order', {
      p_order: orderId, p_checkout: checkout.id, p_product: 'animated', p_currency: 'jpy', p_amount: 900,
    })
  })

  it('ignores incomplete payments and sessions for another app', async () => {
    expect((await POST(eventRequest('checkout.session.completed', { ...checkout, payment_status: 'unpaid' }))).status).toBe(200)
    expect((await POST(eventRequest('checkout.session.completed', { ...checkout, metadata: { purchase_type: 'pro_membership' } }))).status).toBe(200)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects a paid amount that differs from the sticker pack price', async () => {
    expect((await POST(eventRequest('checkout.session.completed', { ...checkout, amount_total: 998 }))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each(['charge.refunded', 'refund.created', 'refund.updated'])('revokes a fully settled order on %s', async type => {
    refunds.mockReturnValue([{ ...settled, amount: 200 }, { ...settled, amount: 799 }])
    const response = await POST(eventRequest(type, type === 'charge.refunded' ? charge : settled))
    expect(response.status).toBe(200)
    expect(sessions).toHaveBeenCalledWith(expect.objectContaining({ payment_intent: 'pi_1' }))
    expect(rpc).toHaveBeenCalledWith('fulfill_sticker_pack_order', {
      p_order: orderId, p_checkout: checkout.id, p_product: 'legacy', p_currency: 'usd', p_amount: 999, p_refunded: true,
    })
  })

  it('reconciles a late paid event against a refund before dispatching work', async () => {
    const response = await POST(eventRequest('checkout.session.completed', { ...checkout, payment_intent: 'pi_1' }))
    expect(response.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('fulfill_sticker_pack_order', expect.objectContaining({
      p_order: orderId, p_refunded: true,
    }))
  })

  it('leaves access intact for partial or pending refunds and payments for another app', async () => {
    expect((await POST(eventRequest('charge.refunded', { ...charge, refunded: false }))).status).toBe(200)
    expect(sessions).not.toHaveBeenCalled()
    refunds.mockReturnValue([{ ...settled, amount: 200 }, { ...settled, amount: 799, status: 'pending' }])
    expect((await POST(eventRequest('charge.refunded', charge))).status).toBe(200)
    sessions.mockResolvedValue({ data: [{ ...expanded, metadata: { app: 'other' } }] })
    expect((await POST(eventRequest('refund.updated', settled))).status).toBe(200)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('asks Stripe to retry when refund confirmation fails', async () => {
    sessions.mockRejectedValue(new Error('Offline'))
    expect((await POST(eventRequest('refund.updated', settled))).status).toBe(500)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects sandbox events in production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    expect((await POST(eventRequest('checkout.session.completed', checkout))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
})
