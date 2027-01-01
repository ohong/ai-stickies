// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { runStickerJobs } from '@/src/lib/services/generation-jobs.service'
import { generateStickerPack, PackContinuation } from '@/src/lib/services/pack.service'
import { ImagePollPending } from '@/src/lib/ai/image-poll-pending'

vi.mock('@/src/lib/services/pack.service', async original => ({
  ...await original<typeof import('@/src/lib/services/pack.service')>(), generateStickerPack: vi.fn(),
}))

const old = new Date(Date.now() - 60 * 60_000).toISOString()

it.each([
  [new PackContinuation('Batch finished'), true],
  [new ImagePollPending('New slot', new Date().toISOString()), true],
  [new ImagePollPending('Stalled slot', old), false],
] as const)('handles a long-running pack with %s', async (error, shouldResume) => {
  const job = {
    id: 'pack', image_provider: 'runway', lease_token: 'lease', preview_id: 'portrait',
    generation_id: 'generation', created_at: old,
  }
  const rpc = vi.fn(() => ({ throwOnError: async () => ({ data: [job] }) }))
  const update = vi.fn(() => query)
  const query = {
    update, select: () => query, eq: () => query, single: () => query,
    throwOnError: async () => ({ data: {} }),
  }
  vi.mocked(createAdminClient).mockReturnValue({ rpc, from: () => query } as unknown as ReturnType<typeof createAdminClient>)
  vi.mocked(generateStickerPack).mockRejectedValueOnce(error)
  await runStickerJobs(job.generation_id)
  if (shouldResume) {
    expect(update).toHaveBeenCalledWith({ lease_until: expect.any(String) })
    expect(rpc).toHaveBeenCalledTimes(1)
  } else {
    expect(rpc).toHaveBeenCalledWith('finish_sticker_job', expect.objectContaining({ p_success: false }))
  }
})
