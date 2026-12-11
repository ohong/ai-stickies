#!/usr/bin/env bun
import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { dryRunImage } from '../src/lib/ai/runway'
import { generateImage, getImageProvider, resultToBase64 } from '../src/lib/ai/provider'
import { processForLine } from '../src/lib/services/image-processing.service'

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
  const rawAlpha = (await sharp(raw).stats()).channels[3]
  const nativeTransparency = rawAlpha != null && rawAlpha.min < 255 && rawAlpha.max > 0
  if (provider === 'nano-banana-3' && !nativeTransparency)
    throw new Error('Nano Banana output did not contain visible artwork with native alpha')
  const image = await processForLine(raw)
  const output = `/tmp/ai-stickies-${provider}-smoke.png`
  await writeFile(output, image)
  console.log({
    model: result.model,
    credits: result.costCredits,
    usage: result.usage,
    nativeTransparency,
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
