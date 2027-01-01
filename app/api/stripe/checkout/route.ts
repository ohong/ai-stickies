import { NextRequest, NextResponse } from 'next/server'
import { validate as isUuid } from 'uuid'
import { getAppUrl, hasImageCredentials, isStripeCheckoutConfigured } from '@/src/lib/config'
import { getUser } from '@/src/lib/services/auth.service'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getImageProvider } from '@/src/lib/ai/provider'
import { isLocale, translator } from '@/src/lib/locale'
import { checkoutState, matchesPackOrder, paymentExpansion } from '@/src/lib/stripe/pack-payment'
import { getStripe } from '@/src/lib/stripe/client'
import { getPackPrice, isPackProduct, packName, validPackPrice, type OrderProduct } from '@/src/constants/pack-price'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user?.email || user.is_anonymous) {
      return NextResponse.json({ error: 'Sign in to buy a sticker pack.', code: 'AUTH_REQUIRED' }, { status: 401 })
    }

    const { generationId, previewId, product, locale, resume } = await request.json().catch(() => ({})) ?? {}
    if (!isUuid(generationId) || !isUuid(previewId)) {
      return NextResponse.json({ error: 'Choose a style before checking out.' }, { status: 400 })
    }

    const unavailable = () => NextResponse.json(
      { error: 'Sticker pack checkout is temporarily unavailable.', code: 'CHECKOUT_UNAVAILABLE' }, { status: 503 }
    )
    if (!isStripeCheckoutConfigured()) return unavailable()

    const quote = isPackProduct(product) && isLocale(locale)
      ? getPackPrice(product, locale) : null
    if (resume !== true && !quote) {
      return NextResponse.json({ error: 'Choose a sticker pack and language.' }, { status: 400 })
    }
    const requested = resume === true ? null : quote
    const db = createAdminClient()
    const terms = {
      p_generation: generationId,
      p_preview: previewId,
      p_user: user.id,
      p_provider: getImageProvider(),
      p_locale: requested ? locale : 'en',
      p_product: requested ? product : null,
      p_currency: requested?.currency ?? null,
      p_amount: requested?.amount ?? null,
    }
    const atCapacity = () => NextResponse.json(
      { error: 'Daily generation capacity reached.', code: 'DAILY_BUDGET' }, { status: 429 }
    )
    const { data: orderId, error: orderError } = await db.rpc('reserve_sticker_pack_order', terms)
    if (orderError) {
      switch (orderError.message) {
        case 'DAILY_BUDGET':
          return atCapacity()
        case 'ORDER_NOT_FOUND':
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
      .select('stripe_session_id,previous_session_id,paid_at,product,currency,amount,checkout_locale,image_provider').eq('id', orderId).single().throwOnError()
    if (order.paid_at) {
      return NextResponse.json({ error: 'Sticker pack already purchased.', code: 'ALREADY_PURCHASED' }, { status: 409 })
    }

    const stripe = getStripe()
    let checkoutId = order.stripe_session_id
    const changed = requested && (order.product !== product || order.currency !== requested.currency || order.amount !== requested.amount)
    const locked = () => NextResponse.json({ error: 'Resume your existing checkout.', code: 'PRODUCT_LOCKED' }, { status: 409 })
    if (checkoutId) {
      const existing = await stripe.checkout.sessions.retrieve(checkoutId, { expand: paymentExpansion })
      if (existing.id !== checkoutId || existing.livemode !== (process.env.VERCEL_ENV === 'production') ||
          !matchesPackOrder(existing, orderId, order)) throw new Error('Unexpected stored Checkout Session')
      const state = checkoutState(existing)
      if (state === 'open' && existing.url) {
        if (!hasImageCredentials(order.image_provider ?? terms.p_provider)) return unavailable()
        return changed ? locked() : NextResponse.json({ url: existing.url })
      }
      if (state !== 'unpaid') {
        return NextResponse.json({ error: 'Stripe is confirming your payment.', code: 'PAYMENT_PENDING' }, { status: 409 })
      }
      if (order.product !== 'legacy' || requested) {
        const nextTerms = requested ? terms : {
          ...terms, p_product: order.product, p_currency: order.currency, p_amount: order.amount, p_locale: order.checkout_locale,
        }
        const { error } = await db.rpc('reserve_sticker_pack_order', { ...nextTerms, p_expired_checkout: checkoutId })
        if (error?.message === 'DAILY_BUDGET') return atCapacity()
        if (error?.message === 'CHECKOUT_MISMATCH' || error?.message === 'ALREADY_PAID') return locked()
        if (error) throw error
        Object.assign(order, {
          previous_session_id: checkoutId, image_provider: terms.p_provider,
          product: nextTerms.p_product, currency: nextTerms.p_currency,
          amount: nextTerms.p_amount, checkout_locale: nextTerms.p_locale,
        })
        checkoutId = null
      }
    } else if (changed) return locked()

    if (!hasImageCredentials(order.image_provider ?? terms.p_provider)) return unavailable()
    const sku: OrderProduct = order.product
    if (!validPackPrice(sku, order.currency, order.amount)) throw new Error('Invalid order price')
    const language = isLocale(order.checkout_locale) ? order.checkout_locale : 'en'
    const t = translator(language)
    const details = sku === 'legacy' ? null : getPackPrice(sku, language)
    const count = details?.stickerCount
    const legacyPrice = process.env.STRIPE_STICKER_PACK_PRICE_ID
    const line = !details && legacyPrice ? { price: legacyPrice } : {
      price_data: {
        currency: order.currency,
        unit_amount: order.amount,
        product_data: {
          name: sku === 'legacy' ? 'AI Stickies · 10 stickers' :
            'AI Stickies ' + packName(t, sku) + ' · ' + t(`${count} stickers`, `${count} 張貼圖`, `${count}枚`, `สติกเกอร์ ${count} รูป`),
        },
      },
    }
    const origin = getAppUrl()
    const selection = new URLSearchParams({ generationId, selected: previewId })
    if (details) {
      selection.set('product', sku)
      selection.set('locale', language)
    }
    // Every retry must send the same language and price to Stripe.
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      ...(details && { locale: language }),
      adaptive_pricing: { enabled: false },
      branding_settings: { display_name: 'AI Stickies' },
      customer_email: user.email,
      line_items: [{ ...line, quantity: 1 }],
      success_url: `${origin}/create/results?${selection}&checkout=success`,
      cancel_url: `${origin}/create/styles?${selection}&checkout=canceled`,
      metadata: { app: 'ai-stickies', order_id: orderId, ...(details && { product: sku }) },
    }, {
      idempotencyKey: `ai-stickies-order-${orderId}-${checkoutId ?? order.previous_session_id ?? 'initial'}`,
    })
    if (!session.url || session.livemode !== (process.env.VERCEL_ENV === 'production') ||
        !matchesPackOrder(session, orderId, order)) {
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
