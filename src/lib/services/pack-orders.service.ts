import { createAdminClient } from '../supabase/admin'
import type { PackOrderStatus } from '@/src/types/pack-order'

interface OrderRow {
  id: string
  preview_id: string
  paid_at: string | null
  style_previews: { style_name: string }
  generation_jobs: {
    status: PackOrderStatus['jobStatus']
    retry_started_at: string | null
    requires_support: boolean
  } | null
}

export async function getPackOrders(generationId: string, userId: string): Promise<PackOrderStatus[]> {
  const { data } = await createAdminClient()
    .from('sticker_pack_orders')
    .select('id, preview_id, paid_at, style_previews(style_name), generation_jobs(status, retry_started_at, requires_support)')
    .eq('generation_id', generationId)
    .eq('user_id', userId)
    .returns<OrderRow[]>()
    .throwOnError()

  return data.map(order => {
    const job = order.generation_jobs
    return {
      orderId: order.id,
      previewId: order.preview_id,
      styleName: order.style_previews.style_name,
      purchaseStatus: order.paid_at ? 'paid' : 'pending',
      jobStatus: job?.status,
      canRetry: job?.status === 'failed' && !job.retry_started_at && !job.requires_support,
    }
  })
}
