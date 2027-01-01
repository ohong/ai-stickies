// @vitest-environment node
import { after, NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/generate/previews/route'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getRequestActor } from '@/src/lib/services/authorization.service'

vi.mock('next/server', async original => ({
  ...await original<typeof import('next/server')>(), after: vi.fn(),
}))
vi.mock('@/src/lib/services/authorization.service', () => ({ getRequestActor: vi.fn() }))

const rpc = vi.fn()
const generationId = crypto.randomUUID()
const uploadId = crypto.randomUUID()
const sourcePreviewId = crypto.randomUUID()

function preview(body: object) {
  return POST(new NextRequest('https://example.org/api/generate/previews', {
    method: 'POST', body: JSON.stringify({ generationId, language: 'th', ...body }),
  }))
}

beforeEach(() => {
  vi.clearAllMocks()
  rpc.mockResolvedValue({ error: null })
  vi.mocked(createAdminClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>)
  vi.mocked(getRequestActor).mockResolvedValue({ sessionId: 'session', userId: 'owner' })
})

it('reuses an owned portrait with new captions without starting another image job', async () => {
  const captions = Array(24).fill('ขอบคุณ')
  const response = await preview({ sourcePreviewId, captions, personalContext: 'birthday' })
  expect(response.status).toBe(202)
  expect(await response.json()).toEqual({ generationId })
  expect(rpc).toHaveBeenCalledWith('reuse_sticker_preview', {
    p_generation: generationId, p_source: sourcePreviewId, p_user: 'owner',
    p_language: 'th', p_context: 'birthday', p_captions: captions,
  })
  expect(after).not.toHaveBeenCalled()
})

it('rejects anonymous, mixed and inaccessible portrait requests', async () => {
  vi.mocked(getRequestActor).mockResolvedValueOnce({ sessionId: 'session', userId: null })
  expect((await preview({ sourcePreviewId })).status).toBe(401)
  expect((await preview({ sourcePreviewId, uploadId })).status).toBe(400)
  expect((await preview({ sourcePreviewId, language: ['th'] })).status).toBe(400)
  expect(rpc).not.toHaveBeenCalled()
  rpc.mockResolvedValueOnce({ error: { message: 'ACCESS_DENIED' } })
  expect((await preview({ sourcePreviewId })).status).toBe(404)
  expect(after).not.toHaveBeenCalled()
})

it('defers a free preview without scheduling work when the daily allowance is exhausted', async () => {
  rpc.mockResolvedValueOnce({ error: { message: 'DAILY_BUDGET' } })
  const response = await preview({ uploadId })
  expect(response.status).toBe(429)
  expect(await response.json()).toMatchObject({ code: 'DAILY_BUDGET' })
  expect(after).not.toHaveBeenCalled()
})
