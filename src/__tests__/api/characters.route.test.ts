// @vitest-environment node
import { createClient } from '@supabase/supabase-js'
import { beforeEach, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/characters/route'
import { getRequestActor } from '@/src/lib/services/authorization.service'
import { createAdminClient } from '@/src/lib/supabase/admin'

vi.mock('@/src/lib/services/authorization.service', () => ({ getRequestActor: vi.fn() }))

const owner = crypto.randomUUID()
const selected = crypto.randomUUID()
const endpoint = 'https://example.org/api/characters'
const fetchStorage = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getRequestActor).mockResolvedValue({ userId: owner, sessionId: null })
  vi.mocked(createAdminClient).mockReturnValue(createClient('https://example.org', 'test-key', {
    global: { fetch: fetchStorage },
    auth: { persistSession: false, autoRefreshToken: false },
  }))
})

it('requires a verified user and refuses malformed selections before accessing storage', async () => {
  vi.mocked(getRequestActor).mockResolvedValueOnce({ userId: null, sessionId: 'anonymous' })
  expect((await GET(new Request(endpoint))).status).toBe(401)
  expect((await GET(new Request(endpoint + '?selected=invalid'))).status).toBe(400)
  expect(fetchStorage).not.toHaveBeenCalled()
})

it('scopes deep links to the signed-in account and never signs missing portraits', async () => {
  fetchStorage.mockResolvedValueOnce(Response.json([]))
  const response = await GET(new Request(endpoint + '?selected=' + selected + '&userId=other'))
  expect(response.status).toBe(404)
  expect(fetchStorage).toHaveBeenCalledTimes(1)
  const params = new URL(String(fetchStorage.mock.calls[0][0])).searchParams
  expect(params.get('id')).toBe('eq.' + selected)
  expect(params.get('generations.user_id')).toBe('eq.' + owner)
  expect(params.get('generations.sessions.user_id')).toBe('eq.' + owner)
  expect(params.get('generations.sessions.cleanup_claimed_at')).toBe('is.null')
  expect(params.get('select')).toContain('generations!inner')
  expect(params.get('select')).toContain('sessions!inner')
})

it('lists original portraits with private signed images and no owner or session metadata', async () => {
  fetchStorage.mockResolvedValueOnce(Response.json([{
    id: selected, style_name: 'Chibi', created_at: '2026-11-01', preview_storage_path: 'one.png',
    generations: { user_id: owner },
  }])).mockResolvedValueOnce(Response.json([{ path: 'one.png', signedURL: '/one.png?token=test' }]))
  const response = await GET(new Request(endpoint))
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  const params = new URL(String(fetchStorage.mock.calls[0][0])).searchParams
  expect(params.get('generations.source_preview_id')).toBe('is.null')
  expect(await response.json()).toEqual({
    characters: [{ id: selected, style: 'Chibi', createdAt: '2026-11-01', previewUrl: expect.stringContaining('/one.png?token=test') }],
    hasMore: false,
  })
})
