import type Stripe from 'stripe'
import { validate as isUuid } from 'uuid'
import { validPackPrice } from '@/src/constants/pack-price'
import { getStripe } from './client'
import { createAdminClient } from '@/src/lib/supabase/admin'

export function checkoutState(session: Stripe.Checkout.Session) {
  if (session.payment_status === 'paid') return 'paid'
  if (session.status === 'open') return 'open'
  if (session.status === 'expired') return 'unpaid'
  const payment = session.payment_intent
  // A completed Checkout cannot collect a replacement method. Require a
  // terminal intent or a failed charge before allowing a new hosted session.
  if (session.status === 'complete' && session.payment_status === 'unpaid' && !session.url &&
      payment && typeof payment !== 'string' && payment.amount_received === 0) {
    if (payment.status === 'canceled') return 'unpaid'
    const charge = payment.latest_charge
    if (payment.status === 'requires_payment_method' && charge && typeof charge !== 'string' &&
        charge.payment_intent === payment.id && charge.status === 'failed') return 'unpaid'
  }
  return 'pending'
}

export function matchesPackOrder(session: Stripe.Checkout.Session, orderId: string,
  order?: { product: string; amount: number; currency: string }) {
  const product = session.metadata?.product ?? 'legacy'
  if (order && (order.product !== product || order.amount !== session.amount_total || order.currency !== session.currency)) return false
  return isUuid(orderId) && session.metadata?.app === 'ai-stickies' && session.metadata.order_id === orderId &&
    session.mode === 'payment' && validPackPrice(product, session.currency, session.amount_total)
}

// Webhook delivery and a buyer returning to the app can confirm the same session concurrently.
export async function recordPackPayment(session: Stripe.Checkout.Session, orderId: string, refunded = false) {
  if (!matchesPackOrder(session, orderId) || (!refunded && session.payment_status !== 'paid')) throw new Error('Unexpected sticker pack payment')
  const { data, error } = await createAdminClient().rpc('fulfill_sticker_pack_order', {
    p_order: orderId, p_checkout: session.id, p_product: session.metadata?.product ?? 'legacy',
    p_amount: session.amount_total, p_currency: session.currency, ...(refunded && { p_refunded: true }),
  })
  if (error) throw error
  return data as string | null
}

export const paymentExpansion = ['payment_intent.latest_charge']

// A Charge can include pending refunds. Only settled refunds totaling the entire
// payment revoke access, including when several partial refunds add up to it.
export async function hasFullRefund(session: Stripe.Checkout.Session) {
  const payment = session.payment_intent
  if (!payment || typeof payment === 'string') return false
  const charge = payment.latest_charge
  if (!charge || typeof charge === 'string' || !charge.refunded) return false
  if (charge.amount !== session.amount_total || charge.currency !== session.currency ||
      charge.amount_refunded !== charge.amount || charge.livemode !== session.livemode ||
      charge.payment_intent !== payment.id) throw new Error('Unexpected refunded charge')
  let settled = 0
  for await (const refund of getStripe().refunds.list({ charge: charge.id, limit: 100 }, { timeout: 4500, maxNetworkRetries: 0 })) {
    if (refund.status === 'succeeded' && refund.currency === charge.currency && refund.charge === charge.id) {
      settled += refund.amount
    }
  }
  return settled === charge.amount
}

// Use Stripe's payment relationship so this also works for pre-catalog sessions
// and shared Stripe accounts without an app-specific PaymentIntent metadata tag.
export async function reconcilePackRefund(intent: string | Stripe.PaymentIntent | null) {
  const id = typeof intent === 'string' ? intent : intent?.id
  if (!id) return
  const sessions = await getStripe().checkout.sessions.list({
    payment_intent: id, limit: 2, expand: ['data.payment_intent.latest_charge'],
  })
  if (sessions.has_more || sessions.data.length > 1) throw new Error('Ambiguous checkout payment')
  const session = sessions.data[0]
  if (session?.metadata?.app !== 'ai-stickies') return
  const orderId = session.metadata.order_id
  if (session.livemode !== (process.env.VERCEL_ENV === 'production') || !matchesPackOrder(session, orderId) ||
      !session.payment_intent || typeof session.payment_intent === 'string' || session.payment_intent.id !== id) {
    throw new Error('Unexpected refund payment')
  }
  if (await hasFullRefund(session)) await recordPackPayment(session, orderId, true)
}

// Delayed or redelivered completion events can predate a settled refund.
export async function reconcilePackCompletion(event: Stripe.Checkout.Session, orderId: string) {
  if (!event.payment_intent) return recordPackPayment(event, orderId)
  const session = await getStripe().checkout.sessions.retrieve(event.id, { expand: paymentExpansion })
  if (session.id !== event.id || session.livemode !== (process.env.VERCEL_ENV === 'production') ||
      !matchesPackOrder(session, orderId)) throw new Error('Unexpected checkout payment')
  return recordPackPayment(session, orderId, await hasFullRefund(session))
}
