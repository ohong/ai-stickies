import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { cleanupExpiredSessions } from '@/src/lib/services/session-cleanup'

function createBuilder(
  terminalMethod: 'is' | 'eq' | 'in',
  result: { data?: unknown; error?: { message: string } | null }
) {
  const builder = {
    select: vi.fn().mockReturnThis(),
    lt: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
  }
  builder[terminalMethod] = vi.fn().mockResolvedValue({
    data: result.data ?? null,
    error: result.error ?? null,
  })
  return builder
}

describe('cleanupExpiredSessions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('removes all expired transfers beyond the first hundred storage paths', async () => {
    const files = [
      ...Array.from({ length: 100 }, () => crypto.randomUUID() + '/' + crypto.randomUUID() + '.webp'),
      ...Array.from({ length: 22 }, (_, i) => 'line/test-' + i + '.png'),
    ]
    const pending = new Set(files)
    const removed: string[] = []
    const admin = {
      rpc: (name: string) => name === 'claim_abandoned_uploads' ? {
        throwOnError: async () => ({data: [...pending].slice(0,100).map(storage_path => ({storage_path}))}),
      } : {data: []},
      storage: {from: () => ({
        remove: async (paths: string[]) => { removed.push(...paths); return {error: null} },
      })},
      from: () => ({
        delete: () => ({
          in: (_key: string, paths: string[]) => ({
            throwOnError: async () => {
              const query = new URLSearchParams({ storage_path: 'in.(' + paths.join(',') + ')' })
              if (query.toString().length > 8192) throw new Error('URI too long')
              paths.forEach(path => pending.delete(path))
            },
          }),
        }),
      }),
    }
    vi.mocked(createAdminClient).mockReturnValue(admin as unknown as ReturnType<typeof createAdminClient>)
    expect(await cleanupExpiredSessions()).toEqual({deletedCount: 0, error: null})
    expect(removed).toEqual(files)
    expect(pending.size).toBe(0)
  })

  it('deletes only expired anonymous sessions without public packs and removes storage artifacts', async () => {
    const builders = [createBuilder('in', { data: null })]
    const objects = (paths: string[]) => ({throwOnError:vi.fn().mockResolvedValue({data:paths.map(path=>({path}))})})
    const uploadRemove = vi.fn().mockResolvedValue({ error: null })
    const stickerRemove = vi.fn().mockResolvedValue({ error: null })
    const supabase = {
      rpc: vi.fn().mockReturnValueOnce(objects([])).mockResolvedValueOnce({data:['anon-safe']})
        .mockReturnValueOnce(objects(['anon-safe/photo.png'])).mockReturnValueOnce(objects([]))
        .mockReturnValueOnce(objects(['anon-safe/previews/gen-safe/high.png','gen-safe/pack-safe/pack.zip','gen-safe/pack-safe/01.png'])).mockReturnValueOnce(objects([])),
      from: vi.fn(() => builders.shift()),
      storage: {
        from: vi.fn((bucket: string) => ({
          remove: bucket === 'uploads' ? uploadRemove : stickerRemove,
        })),
      },
    }
    vi.mocked(createAdminClient).mockReturnValue(
      supabase as unknown as ReturnType<typeof createAdminClient>
    )

    const result = await cleanupExpiredSessions()

    expect(result).toEqual({ deletedCount: 1, error: null })
    expect(uploadRemove).toHaveBeenCalledWith(['anon-safe/photo.png'])
    expect(stickerRemove).toHaveBeenCalledWith([
      'anon-safe/previews/gen-safe/high.png',
      'gen-safe/pack-safe/pack.zip',
      'gen-safe/pack-safe/01.png',
    ])
    expect(supabase.from).toHaveBeenLastCalledWith('sessions')
  })
})
