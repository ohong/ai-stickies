import { readPublicSticker } from '@/src/lib/services/share.service'

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; stickerId: string }> }
) {
  try {
    const { slug, stickerId } = await params
    const image = await readPublicSticker(slug, stickerId)
    if (!image) return new Response(null, { status: 404, headers })
    return new Response(image, { headers: { ...headers, 'Content-Type': 'image/png' } })
  } catch (error) {
    console.error('Could not load public sticker', error)
    return new Response(null, { status: 500, headers })
  }
}
