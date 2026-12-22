import sharp from 'sharp'

type Api = (path: string, init?: RequestInit) => Promise<Response>
type Sticker = { imageUrl: string; sequenceNumber: number }

// Exercise the app and its private storage without opening the LINE SDK or sending a message.
export async function verifyLinePickup(api: Api, base: string, stickers: Sticker[]) {
  if (base !== 'http://localhost:34681' || process.env.NEXT_PUBLIC_LINE_LIFF_ID !== '1234567890-Fixture') {
    throw new Error('Expected the release fixture server')
  }
  if (stickers.length !== 8) throw new Error('Expected eight paid stickers')
  const tiles = []
  for (const [i, sticker] of [...stickers].sort((a, b) => a.sequenceNumber - b.sequenceNumber).entries()) {
    if (sticker.sequenceNumber !== i + 1 || new URL(sticker.imageUrl).origin !== process.env.NEXT_PUBLIC_SUPABASE_URL) {
      throw new Error('Unexpected paid sticker')
    }
    const response = await fetch(sticker.imageUrl)
    if (!response.ok) throw new Error('Unavailable paid sticker')
    tiles.push({ input: Buffer.from(await response.arrayBuffer()), top: Math.floor(i / 4) * 320, left: (i % 4) * 370 })
  }
  const tile = tiles[0].input
  const sheet = await sharp({
    create: { width: 1480, height: 640, channels: 4, background: '#00000000' },
  }).composite(tiles).png().toBuffer()
  const paths: string[] = []
  for (const mode of ['launch', 'sheet']) {
    const uploaded = await api('/api/line/liff?' + mode, {
      method: 'POST', headers: { Origin: base, 'Content-Type': 'image/png' },
      body: new Uint8Array(mode === 'launch' ? tile : sheet),
    })
    if (!uploaded.ok) throw new Error('LINE ' + mode + ' upload failed with ' + uploaded.status)
    const { code } = await uploaded.json()
    if (!/^(?:set|liff)-[\w-]{27}$/.test(code)) throw new Error('Unexpected LINE code')
    paths.push('line/' + code + '.png')
    if (mode === 'launch') paths.push('line/' + code + '-preview.png')

    // Neither request has the sender's session. Exactly one must win the claim.
    const claim = () => fetch(base + '/api/line/liff', {
      method: 'POST', headers: { Origin: base, 'Content-Type': 'text/plain' }, body: code,
    })
    const attempts = await Promise.all([claim(), claim()])
    const won = attempts.find(response => response.ok)
    if (!won || !attempts.some(response => response.status === 410)) throw new Error('Pickup was not single use')
    const payload = await won.json()
    if (payload.expiresAt <= Date.now()) throw new Error('Expired pickup')
    const urls = mode === 'launch'
      ? [payload.message.originalContentUrl, payload.message.previewImageUrl]
      : [payload.sheetUrl]
    for (const [index, url] of urls.entries()) {
      if (new URL(url).origin !== process.env.NEXT_PUBLIC_SUPABASE_URL) throw new Error('Unexpected download host')
      const response = await fetch(url)
      if (!response.ok) throw new Error('Signed LINE download failed')
      const received = sharp(await response.arrayBuffer())
      const info = await received.metadata()
      const [width, height] = mode === 'sheet' ? [1480, 640] : index ? [185, 160] : [370, 320]
      if (info.width !== width || info.height !== height || info.format !== 'png' || !info.hasAlpha) {
        throw new Error('Invalid LINE asset')
      }
      if (mode === 'sheet') {
        // Invisible RGB is intentionally scrubbed by the server. Compare on both chat backgrounds.
        for (const background of ['#ffffff', '#161616']) {
          const expected = await sharp(sheet).flatten({ background }).raw().toBuffer()
          const actual = await received.clone().flatten({ background }).raw().toBuffer()
          if (!actual.equals(expected)) throw new Error('LINE pickup changed the paid sticker sheet')
        }
      }
    }
  }
  return paths
}
