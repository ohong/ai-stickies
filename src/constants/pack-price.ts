import type { Translate } from '@/src/lib/locale'

export const PACK_PRODUCTS = ['personal', 'animated', 'deluxe'] as const
export type PackProduct = typeof PACK_PRODUCTS[number]
export type OrderProduct = PackProduct | 'legacy'
export type PackCurrency = 'usd' | 'jpy' | 'twd'

export function packName(t: Translate, product: PackProduct) {
  switch (product) {
    case 'personal': return t('Personal', '個人款', 'ベーシック', 'ส่วนตัว')
    case 'animated': return t('Animated', '動態款', 'アニメーション', 'เคลื่อนไหว')
    case 'deluxe': return t('Deluxe', '豪華款', 'デラックス', 'ดีลักซ์')
  }
}

const catalog = {
  personal: { name: 'Personal', stickerCount: 8, redraws: 1, animated: false, prices: { usd: 399, jpy: 500, twd: 9900 } },
  animated: { name: 'Animated', stickerCount: 8, redraws: 2, animated: true, prices: { usd: 699, jpy: 900, twd: 17900 } },
  deluxe: { name: 'Deluxe', stickerCount: 24, redraws: 3, animated: false, prices: { usd: 999, jpy: 1480, twd: 24900 } },
}

export function isPackProduct(value: unknown): value is PackProduct {
  return PACK_PRODUCTS.some(id => id === value)
}

export function formatPackPrice(amount: number, currency: string) {
  const locale = currency === 'jpy' ? 'ja-JP' : 'en-US'
  return new Intl.NumberFormat(locale, {
    style: 'currency', currency, minimumFractionDigits: currency === 'usd' ? 2 : 0,
  }).format(currency === 'jpy' ? amount : amount / 100)
}

export function getPackPrice(product: PackProduct, locale: string) {
  const currency: PackCurrency = locale === 'ja' ? 'jpy' : locale === 'zh-TW' ? 'twd' : 'usd'
  const { prices, ...details } = catalog[product]
  const amount = prices[currency]
  return { ...details, currency, amount, formatted: formatPackPrice(amount, currency) }
}

export function validPackPrice(product: unknown, currency: string | null, amount: number | null) {
  if (product === 'legacy') return currency === 'usd' && amount === 999
  return isPackProduct(product) && (currency === 'usd' || currency === 'jpy' || currency === 'twd') &&
    catalog[product].prices[currency] === amount
}
