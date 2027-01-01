#!/usr/bin/env bun

import Stripe from 'stripe'
import { PACK_PRODUCTS, getPackPrice } from '../src/constants/pack-price'
import { isStripeCheckoutConfigured } from '../src/lib/config'

async function main() {
  if (!isStripeCheckoutConfigured()) throw new Error('Configure email sign-in, Stripe API key and webhook secret')
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { typescript: true })
  const sessions = await stripe.checkout.sessions.list({ limit: 1 })
  if (sessions.data.some(session => session.livemode !== (process.env.VERCEL_ENV === 'production'))) {
    throw new Error('Stripe session mode does not match the environment')
  }
  for (const product of PACK_PRODUCTS) {
    const prices = ['en', 'ja', 'zh-TW'].map(locale => getPackPrice(product, locale).formatted)
    console.log(product, ...prices)
  }
  console.log('Checkout Sessions read access verified. Inline prices shown above are local. No payment created.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
