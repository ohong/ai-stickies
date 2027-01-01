import { hasStripeReadKey } from '../config'
import { getStripe } from '../stripe/client'
import { checkoutState, hasFullRefund, matchesPackOrder, paymentExpansion, recordPackPayment } from '../stripe/pack-payment'
import { createAdminClient } from '../supabase/admin'
import type { PackOrderStatus } from '@/src/types/pack-order'

interface OrderRow extends Pick<PackOrderStatus, 'product' | 'currency' | 'amount' | 'redraws'> {
  checkout_locale: PackOrderStatus['checkoutLocale']
  sticker_count: number
  id: string
  preview_id: string
  stripe_session_id: string | null
  paid_at: string | null
  refunded_at: string | null
  style_previews: { style_name: string }
  generation_jobs: {
    status: PackOrderStatus['jobStatus']
    retry_started_at: string | null
    requires_support: boolean
  } | null
}

async function purchaseStatus(order: OrderRow): Promise<PackOrderStatus['purchaseStatus']> {
  if (order.refunded_at) return 'refunded'
  const fallback = order.paid_at ? 'paid' : 'unknown'
  // Avoid a provider lookup on every progress poll. The webhook revokes
  // running jobs immediately. Finished orders reconcile on the next visit.
  if (order.paid_at && (order.generation_jobs?.status === 'queued' || order.generation_jobs?.status === 'running')) return 'paid'
  if (!order.stripe_session_id) return 'unpaid'
  if (!hasStripeReadKey()) return fallback

  let confirmedRefund = false
  try {
    const session = await getStripe().checkout.sessions.retrieve(order.stripe_session_id,
      { expand: paymentExpansion }, { timeout: 4500, maxNetworkRetries: 0 })
    if (session.id !== order.stripe_session_id || session.livemode !== (process.env.VERCEL_ENV === 'production') ||
        !matchesPackOrder(session, order.id, order)) return fallback
    confirmedRefund = await hasFullRefund(session)
    if (confirmedRefund) {
      await recordPackPayment(session, order.id, true)
      return 'refunded'
    }
    if (order.paid_at) return 'paid'
    const state = checkoutState(session)
    if (state === 'paid' && await recordPackPayment(session, order.id) === null) return 'refunded'
    return state
  } catch (error) {
    if (confirmedRefund) throw error
    console.warn('Could not confirm sticker pack checkout', order.id)
    return fallback
  }
}

export async function getPackOrders(generationId: string, userId: string): Promise<PackOrderStatus[]> {
  const { data } = await createAdminClient()
    .from('sticker_pack_orders')
    .select('id, preview_id, product, checkout_locale, currency, amount, sticker_count, redraws, stripe_session_id, paid_at, refunded_at, style_previews(style_name), generation_jobs(status, retry_started_at, requires_support)')
    .eq('generation_id', generationId)
    .eq('user_id', userId)
    .returns<OrderRow[]>()
    .throwOnError()

  const supportEmail = process.env.STRIPE_SUPPORT_EMAIL?.trim()
  return Promise.all(data.map(async order => {
    const status = await purchaseStatus(order)
    const job = status === 'refunded' ? null : order.generation_jobs
    return {
      orderId: order.id,
      product: order.product,
      checkoutLocale: order.checkout_locale,
      stickerCount: order.sticker_count,
      redraws: order.redraws,
      currency: order.currency,
      amount: order.amount,
      isBound: Boolean(order.stripe_session_id),
      previewId: order.preview_id,
      styleName: order.style_previews.style_name,
      purchaseStatus: status,
      jobStatus: job?.status ?? (status === 'paid' && !order.paid_at ? 'queued' as const : undefined),
      supportEmail: order.paid_at && job?.status === 'failed' ? supportEmail : undefined,
      canRetry: job?.status === 'failed' && !job.retry_started_at && !job.requires_support,
    }
  }))
}
