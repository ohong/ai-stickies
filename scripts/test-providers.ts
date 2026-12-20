#!/usr/bin/env bun
import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { artBounds } from '../src/lib/studio/matte'
import { dryRunImage } from '../src/lib/ai/runway'
import { generateImage, getImageProvider, resultToBase64 } from '../src/lib/ai/provider'
import { ensureTransparency, processForLine } from '../src/lib/services/image-processing.service'

const input = {
  prompt:
    'A cheerful chibi sticker of the reference character waving, bold dark outline, transparent background.',
  referenceImage: (await readFile('public/stickers/chibi/01.png')).toString(
    'base64',
  ),
  referenceImageMimeType: 'image/png',
}
const provider = getImageProvider()
if (provider === 'runway') {
  const routing = await dryRunImage(input)
  console.log('Runway budget check:', routing)
} else if (!process.env.GEMINI_API_KEY) {
  throw new Error('GEMINI_API_KEY not configured')
}
if (process.argv.includes('--live')) {
  const started = Date.now()
  const result = await generateImage(input)
  const { data } = await resultToBase64(result)
  const raw = Buffer.from(data, 'base64')
  const pixels = await sharp(raw).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const nativeTransparency = artBounds(pixels.data, pixels.info.width, pixels.info.height).transparent
  if (provider === 'nano-banana-3' && !nativeTransparency)
    throw new Error('Nano Banana output did not contain visible artwork with native alpha')
  if (nativeTransparency) {
    const verified = await sharp(await ensureTransparency(raw)).raw().toBuffer()
    if (!verified.equals(pixels.data)) throw new Error('Native transparency was altered')
  }
  const rawOutput = `/tmp/ai-stickies-${provider}-original.png`
  await writeFile(rawOutput, raw)
  const image = await processForLine(raw)
  const output = `/tmp/ai-stickies-${provider}-smoke.png`
  await writeFile(output, image)
  console.log({
    model: result.model,
    credits: result.costCredits,
    usage: result.usage,
    rawOutput,
    nativeTransparency,
    clearPixels: pixels.data.filter((value,i) => i%4 === 3 && value === 0).length,
    softPixels: pixels.data.filter((value,i) => i%4 === 3 && value > 0 && value < 255).length,
    elapsedSeconds: (Date.now() - started) / 1000,
    output,
  })
} else {
  console.log(
    provider === 'runway'
      ? 'Dry run only. Add --live to generate one image for at most $0.04 including one confirmed-failure retry.'
      : 'Configuration check only. Add --live to submit one token-metered 1K Nano Banana 3 image.'
  )
}
