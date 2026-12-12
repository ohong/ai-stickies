import { ImageResponse } from 'next/og'
import { getPackBySlug, readPublicSticker } from '@/src/lib/services/share.service'

export const alt = 'AI Stickies pack'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const dynamic = 'force-dynamic'

export default async function OGImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const pack = await getPackBySlug(slug)
  if (!pack) return new Response(null, { status: 404 })

  const thumbnails = await Promise.all(pack.stickers.slice(0, 4).map(async sticker => {
    const art = await readPublicSticker(slug, sticker.id)
    return art && 'data:image/png;base64,' + Buffer.from(await art.arrayBuffer()).toString('base64')
  }))
  if (thumbnails.some(image => !image)) return new Response(null, { status: 404 })

  return new ImageResponse(
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      width: '100%', height: '100%', backgroundColor: '#fffaef', color: '#38251f', gap: 36,
    }}>
      <div style={{ display: 'flex', fontSize: 78, fontWeight: 700 }}>{pack.style_name}</div>
      <div style={{ display: 'flex', gap: 14 }}>
        {thumbnails.map((src, i) => (
          <img key={i} src={src!} alt="" width={264} height={264} style={{
            borderRadius: 42, objectFit: 'contain', backgroundColor: i % 2 ? '#ffe8cd' : '#ffe89b',
            transform: i % 2 ? 'rotate(4deg)' : 'rotate(-4deg)',
          }} />
        ))}
      </div>
      <div style={{ display: 'flex', fontSize: 36, color: '#c33323' }}>AI Stickies</div>
    </div>,
    { ...size, headers: { 'Cache-Control': 'private, no-store' } },
  )
}
