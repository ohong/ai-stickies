// @vitest-environment node
import { beforeAll, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { POST } from '@/app/api/packs/[packId]/export/route'
import { GET } from '@/app/api/public/packs/[slug]/download/route'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getPackFilenames } from '@/src/constants/line-specs'

const rows = Array.from({ length: 24 }, (_, index) => ({
  id: 'sticker-' + index, sequence_number: index + 1, storage_path: index + '.png',
}))
let pack: ReturnType<typeof fixture>
function fixture(count: number) {
  return {
    id: 'set', ready: true, style_name: 'Portrait', sticker_count: count,
    generations: { user_id: 'owner' }, stickers: rows.slice(0, count).reverse(),
  }
}

vi.mock('@/src/lib/services/authorization.service', async importOriginal => ({
  ...await importOriginal<typeof import('@/src/lib/services/authorization.service')>(),
  requirePackAccess: async () => ({ pack }),
}))

beforeAll(async () => {
  const png = await sharp({
    create: { width: 20, height: 20, channels: 4, background: '#446622' },
  }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: '#00000000' }).png().toBuffer()
  const query = {
    select: () => query, eq: () => query, maybeSingle: () => query,
    throwOnError: async () => ({ data: pack }),
  }
  vi.mocked(createAdminClient).mockReturnValue({
    from: () => query,
    storage: { from: () => ({ download: async () => ({ data: new Blob([new Uint8Array(png)]) }) }) },
  } as unknown as ReturnType<typeof createAdminClient>)
})

function marketplace(stickerIds?: string[]) {
  return POST(new Request('https://example.org/export', {
    method: 'POST', headers: { Accept: 'application/zip' },
    body: JSON.stringify({ stickerIds }),
  }), { params: Promise.resolve({ packId: pack.id }) })
}

// Read actual archive entries from the ZIP central directory, excluding file contents.
async function entries(response: Response) {
  expect(response.status).toBe(200)
  const zip = Buffer.from(await response.arrayBuffer())
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06'))
  let cursor = zip.readUInt32LE(end + 16)
  return Array.from({ length: zip.readUInt16LE(end + 10) }, () => {
    expect(zip.readUInt32LE(cursor)).toBe(0x02014b50)
    const length = zip.readUInt16LE(cursor + 28)
    const name = zip.toString('utf8', cursor + 46, cursor + 46 + length)
    cursor += 46 + length + zip.readUInt16LE(cursor + 30) + zip.readUInt16LE(cursor + 32)
    return name
  })
}

it.each([8, 10, 24])('preserves all %i public stickers and defaults to the largest LINE set', async count => {
  pack = fixture(count)
  const download = await GET(new Request('https://example.org/download'), {
    params: Promise.resolve({ slug: 'published' }),
  })
  expect((await entries(download)).sort()).toEqual([...getPackFilenames(count), 'README.txt', 'metadata.json'].sort())
  expect(await entries(await marketplace())).toEqual(getPackFilenames(count === 10 ? 8 : count))
})

it('accepts a 16-image subset and rejects duplicates, unknown ids and unsupported sizes', async () => {
  pack = fixture(24)
  const ids = pack.stickers.slice(0, 16).map(row => row.id)
  expect(await entries(await marketplace(ids))).toEqual(getPackFilenames(16))
  for (const bad of [ids.slice(1), [...ids.slice(1), ids[1]], [...ids.slice(1), 'foreign']])
    expect((await marketplace(bad)).status).toBe(400)
})

it('rejects a partial Deluxe pack even when eight images remain', async () => {
  pack = { ...fixture(8), sticker_count: 24 }
  expect((await marketplace()).status).toBe(409)
})
