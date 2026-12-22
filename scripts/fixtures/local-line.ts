import sharp from 'sharp'

type Api = (path: string, init?: RequestInit) => Promise<Response>

// Exercise the app and its private storage without opening the LINE SDK or sending a message.
export async function verifyLinePickup(api: Api, base: string) {
  if (base !== 'http://localhost:34681' || process.env.NEXT_PUBLIC_LINE_LIFF_ID !== '1234567890-Fixture') {
    throw new Error('Expected the release fixture server')
  }
  const tile = await sharp({
    create: { width: 370, height: 320, channels: 4, background: '#00000000' },
  }).composite([{
    input: { create: { width: 152, height: 172, channels: 4, background: '#ef7350' } },
  }]).png().toBuffer()
  const sheet = await sharp({
    create: { width: 1480, height: 640, channels: 4, background: '#00000000' },
  }).composite(Array.from({ length: 8 }, (_, i) => ({
    input: tile, top: Math.floor(i / 4) * 320, left: (i % 4) * 370,
  }))).png().toBuffer()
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
      const info = await sharp(await response.arrayBuffer()).metadata()
      const [width, height] = mode === 'sheet' ? [1480, 640] : index ? [185, 160] : [370, 320]
      if (info.width !== width || info.height !== height || info.format !== 'png' || !info.hasAlpha) {
        throw new Error('Invalid LINE asset')
      }
    }
  }
  return paths
}
