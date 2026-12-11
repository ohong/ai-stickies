import { NextRequest, NextResponse } from 'next/server'
import { validate as isUuid } from 'uuid'
import { getAppUrl, isStripeCheckoutConfigured } from '@/src/lib/config'
import { getUser } from '@/src/lib/services/auth.service'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getStripe } from '@/src/lib/stripe/client'
import { PACK_PRICE_CENTS, PACK_CURRENCY } from '@/src/constants/pack-price'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Sign in to buy a sticker pack.', code: 'AUTH_REQUIRED' }, { status: 401 })
    }

    const { generationId, previewId } = await request.json().catch(() => ({})) ?? {}
    if (!isUuid(generationId) || !isUuid(previewId)) {
      return NextResponse.json({ error: 'Choose a style before checking out.' }, { status: 400 })
    }

    if (!isStripeCheckoutConfigured()) {
      return NextResponse.json({ error: 'Sticker pack checkout is temporarily unavailable.', code: 'CHECKOUT_UNAVAILABLE' }, { status: 503 })
    }

    const db = createAdminClient()
    const { data: orderId, error: orderError } = await db.rpc('reserve_sticker_pack_order', {
      p_generation: generationId,
      p_preview: previewId,
      p_user: user.id,
    })
    if (orderError) {
      switch (orderError.message) {
        case 'ACCESS_DENIED':
          return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
        case 'ALREADY_PAID':
        case 'ALREADY_RUNNING':
          return NextResponse.json({ error: 'Sticker pack already purchased.', code: 'ALREADY_PURCHASED' }, { status: 409 })
        default:
          throw orderError
      }
    }
    if (!orderId) throw new Error('Stripe checkout reservation did not return an order')

    const { data: order } = await db.from('sticker_pack_orders')
      .select('stripe_session_id,paid_at').eq('id', orderId).single().throwOnError()
    if (order.paid_at) {
      return NextResponse.json({ error: 'Sticker pack already purchased.', code: 'ALREADY_PURCHASED' }, { status: 409 })
    }

    const stripe = getStripe()
    const checkoutId = order.stripe_session_id
    if (checkoutId) {
      const existing = await stripe.checkout.sessions.retrieve(checkoutId, { expand: ['payment_intent'] })
      if (existing.status === 'open' && existing.url) {
        return NextResponse.json({ url: existing.url })
      }
      const payment = typeof existing.payment_intent === 'object' ? existing.payment_intent : null
      const paymentFailed = existing.payment_status !== 'paid' &&
        (payment?.status === 'requires_payment_method' || payment?.status === 'canceled')
      if (existing.status !== 'expired' && !paymentFailed) {
        return NextResponse.json({ error: 'Stripe is confirming your payment.', code: 'PAYMENT_PENDING' }, { status: 409 })
      }
    }

    const origin = getAppUrl()
    const selection = new URLSearchParams({ generationId, selected: previewId })
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      adaptive_pricing: { enabled: false },
      branding_settings: { display_name: 'AI Stickies' },
      customer_email: user.email,
      line_items: [{ price: process.env.STRIPE_STICKER_PACK_PRICE_ID!, quantity: 1 }],
      success_url: `${origin}/create/results?${selection}&checkout=success`,
      cancel_url: `${origin}/create/styles?${selection}&checkout=canceled`,
      metadata: { app: 'ai-stickies', order_id: orderId },
    }, {
      idempotencyKey: `ai-stickies-order-${orderId}-${checkoutId ?? 'initial'}`,
    })
    if (!session.url || session.currency !== PACK_CURRENCY || session.amount_total !== PACK_PRICE_CENTS) {
      console.error('Stripe Checkout Session does not match the sticker pack price', orderId)
      return NextResponse.json({ error: 'Sticker pack checkout is temporarily unavailable.', code: 'CHECKOUT_UNAVAILABLE' }, { status: 503 })
    }

    const { error: bindError } = await db.rpc('bind_sticker_pack_checkout', {
      p_order: orderId,
      p_checkout: session.id,
      p_previous_checkout: checkoutId,
    })
    if (bindError) throw bindError

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Sticker pack checkout failed', error)
    return NextResponse.json({ error: 'Could not start checkout.' }, { status: 500 })
  }
}
