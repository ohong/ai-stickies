import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const alt = 'AI Stickies personalized messaging stickers'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function OpenGraphImage() {
  const artwork = await readFile(
    path.join(process.cwd(), 'public/landing/sticker-wave.png')
  )
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 40,
        background: '#fff6ed',
        color: '#30201d',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', width: 580 }}>
        <strong style={{ fontSize: 82 }}>AI Stickies</strong>
        <span style={{ fontSize: 38 }}>
          Turn your photo into messaging stickers.
        </span>
      </div>
      {/* ImageResponse needs an embedded image during static generation. */}
      <img
        src={'data:image/png;base64,' + artwork.toString('base64')}
        width={360}
        height={360}
        alt=""
      />
    </div>,
    size
  )
}
