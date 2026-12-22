import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

export async function verifyCombinedArchive(response: Response, count: number) {
  if (!response.ok) throw new Error('Combined download returned HTTP ' + response.status)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length <= 4.5 * 1024 * 1024) throw new Error('Combined download too small: ' + bytes.length)
  const temporary = await mkdtemp(join(tmpdir(), 'combined-archive-'))
  try {
    const path = join(temporary, 'combined.zip')
    await writeFile(path, bytes)
    execFileSync('unzip', ['-tqq', path])
    const files = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' }).trim().split('\n')
    if (files.length !== count || files.some(file => !file.endsWith('.zip'))) {
      throw new Error('Incomplete combined download: ' + files.length + ' of ' + count)
    }
    console.log('Combined archive downloaded:', bytes.length, 'bytes in', count, 'packs')
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}

export async function verifyImageArchive(
  response: Response,
  platform: 'line' | 'whatsapp',
  count = platform === 'line' ? 8 : 10
) {
  if (!response.ok) throw new Error(platform + ' export failed')
  const temporary = await mkdtemp(join(tmpdir(), 'sticker-archive-'))
  try {
    const path = join(temporary, 'export.zip')
    await writeFile(path, Buffer.from(await response.arrayBuffer()))
    const files = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' })
      .trim()
      .split('\n')
    const ext = platform === 'line' ? 'png' : 'webp'
    const numbered = Array.from(
      { length: count },
      (_, i) => String(i + 1).padStart(2, '0') + '.' + ext
    )
    const expected = [
      ...numbered,
      ...(platform === 'line' ? ['main.png', 'tab.png'] : ['README.txt']),
    ]
    if (JSON.stringify(files.sort()) !== JSON.stringify(expected.sort()))
      throw new Error('Incorrect ' + platform + ' ZIP entries')
    for (const name of files.filter((name) => !name.endsWith('.txt'))) {
      const png = execFileSync('unzip', ['-p', path, name])
      const meta = await sharp(png).metadata()
      const [width, height] =
        platform === 'whatsapp'
          ? [512, 512]
          : name === 'main.png'
            ? [240, 240]
            : name === 'tab.png'
              ? [96, 74]
              : [370, 320]
      if (
        meta.width !== width ||
        meta.height !== height ||
        meta.format !== ext ||
        png.length > (platform === 'whatsapp' ? 102400 : 1000000)
      )
        throw new Error('Incorrect format or size: ' + name)
    }
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}
