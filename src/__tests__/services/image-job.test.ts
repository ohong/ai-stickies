// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { generateJobImage, ImageCapacityPending } from '@/src/lib/services/image-job.service'
import { ImageRequiresSupport } from '@/src/lib/ai/image-requires-support'

vi.unmock('@/src/lib/supabase/admin')
const job = '10e61484-f375-4cf4-90a8-060da515ddc0'
const render = () => generateJobImage(job, 'lease', 'high', 'nano-banana-3', { prompt: 'A portrait' })
const requests: string[] = []
const recorded: unknown[] = []
let existing: { task_id: string | null } | null
let admission: string

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.org')
  vi.stubEnv('SUPABASE_SECRET_KEY', 'fixture')
  vi.stubEnv('FAL_API_KEY', 'fixture')
  requests.length = recorded.length = 0
  admission = 'reserved'
  existing = null
  vi.stubGlobal('fetch', async (url: string | URL, options: RequestInit) => {
    const path = new URL(url).pathname
    const method = options.method ?? 'GET'
    requests.push(method + ' ' + path)
    if (path.endsWith('/image_submissions') && method === 'GET')
      return Response.json(existing ? [existing] : [])
    if (path.endsWith('/reserve_image_attempt')) return Response.json(admission)
    if (method === 'PATCH') {
      recorded.push(JSON.parse(String(options.body)))
      return new Response(null, { status: 204 })
    }
    if (path === '/google/nano-banana-3') return Response.json({ request_id: 'saved' })
    if (path.endsWith('/pending/status')) return new Response(null, { status: 503 })
    if (path.endsWith('/image_spend')) return Response.json([{ submitted_at: '2026-12-22T02:00:00Z' }])
    if (path.endsWith('/saved/status')) return Response.json({ status: 'COMPLETED' })
    if (path.endsWith('/saved')) return Response.json({
      images: [{ url: 'data:image/png;base64,YQ==' }], usage: { cost: 0.084 },
    })
    throw new Error('Unexpected request ' + path)
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it.each(['busy', 'exhausted:1797984000'])('defers %s work before fal submission', async reason => {
  admission = reason
  await expect(render()).rejects.toBeInstanceOf(ImageCapacityPending)
  expect(requests).toEqual(['GET /rest/v1/image_submissions', 'POST /rest/v1/rpc/reserve_image_attempt'])
})

it('uses the database reset time even when the batch finishes after midnight', async () => {
  admission = 'exhausted:1797984000'
  await expect(render()).rejects.toMatchObject({ resumeAt: new Date(1797984000000) })
})

it('persists the task ID, meters reported cost and resumes without buying another image', async () => {
  await render()
  expect(recorded[0]).toEqual({ task_id: 'fal:saved' })
  expect(recorded[1]).toMatchObject({ reported_usd: 0.084 })
  existing = { task_id: 'fal:saved' }
  await render()
  expect(requests.filter(request => request.startsWith('POST'))).toEqual([
    'POST /rest/v1/rpc/reserve_image_attempt', 'POST /google/nano-banana-3',
  ])
})

it('does not repeat an ambiguous submission', async () => {
  existing = { task_id: null }
  await expect(render()).rejects.toBeInstanceOf(ImageRequiresSupport)
  expect(requests).toEqual(['GET /rest/v1/image_submissions'])
})

it('times a pending image from its own submission without reserving again', async () => {
  existing = { task_id: 'fal:pending' }
  await expect(render()).rejects.toMatchObject({ submittedAt: '2026-12-22T02:00:00Z' })
  expect(requests.every(request => request.startsWith('GET'))).toBe(true)
})
