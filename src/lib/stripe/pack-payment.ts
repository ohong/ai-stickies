import type Stripe from 'stripe'
import { validate as isUuid } from 'uuid'
import { PACK_CURRENCY, PACK_PRICE_CENTS } from '@/src/constants/pack-price'
import { createAdminClient } from '@/src/lib/supabase/admin'

export function checkoutState(session: Stripe.Checkout.Session) {
  if (session.payment_status === 'paid') return 'paid'
  if (session.status === 'open') return 'open'
  const payment = typeof session.payment_intent === 'object' ? session.payment_intent : null
  if (session.status === 'expired' || payment?.status === 'requires_payment_method' || payment?.status === 'canceled') {
    return 'unpaid'
  }
  return 'pending'
}

export function matchesPackOrder(session: Stripe.Checkout.Session, orderId: string) {
  return isUuid(orderId) && session.metadata?.app === 'ai-stickies' && session.metadata.order_id === orderId &&
    session.mode === 'payment' && session.currency === PACK_CURRENCY && session.amount_total === PACK_PRICE_CENTS
}

// Webhook delivery and a buyer returning to the app can confirm the same session concurrently.
export async function recordPackPayment(session: Stripe.Checkout.Session, orderId: string) {
  if (!matchesPackOrder(session, orderId) || session.payment_status !== 'paid') throw new Error('Unexpected sticker pack payment')
  const { data, error } = await createAdminClient().rpc('fulfill_sticker_pack_order', {
    p_order: orderId, p_checkout: session.id,
  })
  if (error) throw error
  return data as string | null
}
