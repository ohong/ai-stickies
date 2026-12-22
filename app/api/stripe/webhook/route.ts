import { after, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { matchesPackOrder, reconcilePackCompletion, reconcilePackRefund } from '@/src/lib/stripe/pack-payment'
import { runStickerJobs } from '@/src/lib/services/generation-jobs.service'

export const runtime = 'nodejs'
export const maxDuration = 300

export async function POST(request: Request) {
  const signature = request.headers.get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Missing Stripe signature' }, { status: 400 })
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Stripe webhook is not configured' }, { status: 503 })
  }

  let event: Stripe.Event
  try {
    event = Stripe.webhooks.constructEvent(await request.text(), signature, secret)
  } catch {
    return NextResponse.json({ error: 'Invalid Stripe signature' }, { status: 400 })
  }
  if (event.livemode !== (process.env.VERCEL_ENV === 'production')) {
    return NextResponse.json({ error: 'Unexpected Stripe event mode' }, { status: 400 })
  }

  if ((event.type === 'charge.refunded' && event.data.object.refunded) ||
      ((event.type === 'refund.created' || event.type === 'refund.updated') && event.data.object.status === 'succeeded')) {
    try {
      await reconcilePackRefund(event.data.object.payment_intent)
    } catch {
      console.error('Could not confirm sticker pack refund', event.id)
      return NextResponse.json({ error: 'Refund reconciliation failed' }, { status: 500 })
    }
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object
    if (session.metadata?.app === 'ai-stickies' && session.payment_status === 'paid') {
      const orderId = session.metadata.order_id
      if (!matchesPackOrder(session, orderId)) {
        console.error('Sticker pack payment does not match order', session.id)
        return NextResponse.json({ error: 'Payment does not match sticker pack order' }, { status: 400 })
      }

      try {
        const generationId = await reconcilePackCompletion(session, orderId)
        if (generationId) after(() => runStickerJobs(generationId))
      } catch (error) {
        console.error('Sticker pack order fulfillment failed', error)
        return NextResponse.json({ error: 'Order fulfillment failed' }, { status: 500 })
      }
    }
  }

  return NextResponse.json({ received: true })
}
