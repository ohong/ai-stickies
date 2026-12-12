export interface PackOrderStatus {
  orderId: string
  previewId: string
  styleName: string
  purchaseStatus: 'open' | 'unpaid' | 'pending' | 'paid' | 'unknown'
  jobStatus?: 'queued' | 'running' | 'done' | 'failed'
  canRetry: boolean
  supportEmail?: string
}
