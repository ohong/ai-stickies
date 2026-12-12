#!/usr/bin/env bun

import Stripe from 'stripe'
import { PACK_PRICE_CENTS, PACK_CURRENCY } from '../src/constants/pack-price'
import { emailSignInMode, isStripeCheckoutConfigured } from '../src/lib/config'

async function main() {
  if (emailSignInMode() === 'off') {
    throw new Error('Configure email sign-in before enabling paid packs')
  }
  if (!isStripeCheckoutConfigured()) {
    throw new Error('Set the Stripe API key, webhook secret, and sticker pack Price ID for this environment')
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { typescript: true })
  const price = await stripe.prices.retrieve(process.env.STRIPE_STICKER_PACK_PRICE_ID!, {
    expand: ['product'],
  })
  const product = price.product

  if (!price.active || price.type !== 'one_time' ||
      price.currency !== PACK_CURRENCY || price.unit_amount !== PACK_PRICE_CENTS ||
      typeof product === 'string' || product.deleted || !product.active ||
      product.metadata.app !== 'ai-stickies') {
    throw new Error('Stripe price must be an active one-time USD $9.99 price for an AI Stickies product')
  }

  const expectedLiveMode = process.env.VERCEL_ENV === 'production'
  if (price.livemode !== expectedLiveMode) {
    throw new Error('Stripe price mode does not match the environment')
  }

  console.log(`Verified ${price.livemode ? 'live' : 'sandbox'} Stripe price for one sticker pack`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
