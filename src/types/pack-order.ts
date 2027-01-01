import type { OrderProduct, PackCurrency } from '@/src/constants/pack-price'
import type { Locale } from '@/src/lib/locale'

export interface PackOrderStatus {
  product: OrderProduct
  checkoutLocale: Locale
  stickerCount: number
  redraws: number
  currency: PackCurrency
  amount: number
  isBound: boolean
  orderId: string
  previewId: string
  styleName: string
  purchaseStatus: 'open' | 'unpaid' | 'pending' | 'paid' | 'refunded' | 'unknown'
  jobStatus?: 'queued' | 'running' | 'done' | 'failed'
  canRetry: boolean
  supportEmail?: string
}
