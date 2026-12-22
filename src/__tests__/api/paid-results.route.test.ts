// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/generations/[generationId]/results/route'
import { createAdminClient } from '@/src/lib/supabase/admin'

vi.mock('@/src/lib/services/authorization.service', () => ({
  requireGenerationAccess: async () => ({
    generation: { user_id: 'owner', session_id: 's', status: 'processing' },
  }),
  AuthorizationError: Error,
}))
vi.mock('@/src/lib/services/session.service', () => ({
  getSession: async () => ({ max_generations: 10, generation_count: 2 }),
}))
const orders = vi.hoisted(() => vi.fn(async (): Promise<object[]> => []))
vi.mock('@/src/lib/services/pack-orders.service', () => ({ getPackOrders: orders }))
vi.mock('@/src/lib/services/generation-jobs.service', () => ({ runStickerJobs: vi.fn() }))
vi.mock('next/server', async importOriginal => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: vi.fn(),
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

async function results(jobs: object[], packs: object[]) {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.pathname.endsWith('/generation_jobs')) {
      expect(url.searchParams.get('order')).toBe('created_at.desc')
      return Response.json(jobs)
    }
    if (url.pathname.endsWith('/sticker_packs')) return Response.json(packs)
    if (url.pathname.endsWith('/stickers')) return Response.json([])
    throw new Error('Unexpected request')
  })
  vi.mocked(createAdminClient).mockReturnValue(createClient('https://fixture.invalid', 'fixture'))
  const response = await GET(new NextRequest('https://fixture.invalid/api/generations/g/results'), {
    params: Promise.resolve({ generationId: 'g' }),
  })
  expect(response.status).toBe(200)
  return response.json()
}

it('counts queued and ready packs once, and restores only redraws that failed before submission', async () => {
  const until = new Date(Date.now() + 90_000).toISOString()
  const data = await results(
    [
      {
        id: 'b',
        preview_id: 'pb',
        product: 'animated',
        sticker_count: 8,
        redraws: 2,
        status: 'queued',
        budget_resume_at: until,
      },
      { id: 'r3', repair_pack_id: 'a', status: 'failed', redraw_restored: true },
      { id: 'r2', repair_pack_id: 'a', status: 'failed', redraw_restored: false },
      { id: 'r1', repair_pack_id: 'a', status: 'done' },
      { id: 'a', preview_id: 'pa', product: 'deluxe', sticker_count: 24, redraws: 3, status: 'done' },
    ],
    [
      { id: 'a', ready: true },
      { id: 'c', ready: true, style_preview_id: 'pc' },
    ]
  )
  expect(data).toMatchObject({
    expectedPacks: 3,
    expectedStickers: 42,
    budgetResumeAt: until,
    repairPending: false,
    packs: [
      { product: 'deluxe', stickerCount: 24, previewId: 'pa', redrawsRemaining: 1, repairStatus: 'failed' },
      { product: 'legacy', stickerCount: 10, previewId: 'pc', redrawsRemaining: 1 },
    ],
  })
})

it('reports paused work before pack creation and keeps polling when a sibling can run', async () => {
  const until = new Date(Date.now() + 90_000).toISOString()
  const queued = { id: 'p', preview_id: 'a', sticker_count: 8, status: 'queued', budget_resume_at: until }
  expect(await results([queued], [])).toMatchObject({ expectedStickers: 8, budgetResumeAt: until })
  expect(
    await results(
      [queued, { id: 'd', preview_id: 'b', sticker_count: 24, status: 'running' }],
      [{ id: 'd', ready: false }]
    )
  ).toMatchObject({ expectedStickers: 32, expectedPacks: 2, budgetResumeAt: null })
})

it('excludes refunded packs, repairs and stale progress while retaining an unaffected purchase', async () => {
  const refund = { previewId: 'p1', purchaseStatus: 'refunded', stickerCount: 24 }
  orders.mockResolvedValueOnce([refund])
  const revoked = { id: 'a', preview_id: 'p1', sticker_count: 24, status: 'running' }
  const repair = { id: 'r', repair_pack_id: 'a', status: 'queued' }
  const pack = { id: 'a', ready: true }
  expect(await results([revoked, repair], [pack])).toMatchObject({
    status: 'completed',
    expectedPacks: 0,
    expectedStickers: 0,
    packs: [],
    budgetResumeAt: null,
    errors: [],
  })
  orders.mockResolvedValueOnce([refund, { previewId: 'p2', purchaseStatus: 'paid', stickerCount: 8 }])
  expect(
    await results(
      [revoked, repair, { id: 'b', preview_id: 'p2', status: 'running', sticker_count: 8 }],
      [pack, { id: 'b', ready: false }]
    )
  ).toMatchObject({
    status: 'processing',
    expectedPacks: 1,
    expectedStickers: 8,
    repairPending: false,
    packs: [{ id: 'b' }],
  })
})
