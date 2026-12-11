export const PACK_PRICE_CENTS = 999
export const PACK_CURRENCY = 'usd'
export const PACK_PRICE = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: PACK_CURRENCY,
}).format(PACK_PRICE_CENTS / 100)
