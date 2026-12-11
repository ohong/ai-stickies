export interface PackOrderStatus {
  orderId: string
  previewId: string
  styleName: string
  purchaseStatus: 'pending' | 'paid'
  jobStatus?: 'queued' | 'running' | 'done' | 'failed'
  canRetry: boolean
}
