import sharp from 'sharp'
import { ImagePollPending } from './image-poll-pending'
import { ImageRequiresSupport } from './image-requires-support'

export const NANO_BANANA_MODEL = 'google/nano-banana-3'
const API = 'https://queue.fal.run/' + NANO_BANANA_MODEL

function request(path = '', body?: object) {
  const key = process.env.FAL_API_KEY?.trim()
  if (!key) throw new Error('FAL_API_KEY not configured')

  return fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Key ' + key,
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  })
}

export async function submitNanoBananaTask(input: {
  prompt: string
  referenceImage?: string
}) {
  const description = input.prompt.trim()
  if (!description) throw new Error('Image prompt must not be empty')
  const reference = input.referenceImage
    ? await sharp(Buffer.from(input.referenceImage, 'base64'))
        .rotate()
        .resize(768, 768, { fit: 'inside', withoutEnlargement: true })
        .png()
        .toBuffer()
    : undefined

  const response = await request(reference ? '/edit' : '', {
    prompt: 'Draw one isolated messaging sticker on transparent pixels. Center it with clear margins and no exterior shadow. Include lettering only when requested. ' + description.slice(0, 1900),
    ...(reference && { image_urls: ['data:image/png;base64,' + reference.toString('base64')] }),
    num_images: 1,
    limit_generations: true,
    output_format: 'png',
    background: 'transparent',
    resolution: '1K',
    aspect_ratio: '1:1',
    thinking_level: 'minimal',
    sync_mode: true,
  })
  if (!response.ok) throw new Error('fal submission failed (' + response.status + ')')
  const { request_id: id } = await response.json()
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id))
    throw new Error('Missing fal request ID')
  return 'fal:' + id
}

async function readTask(path: string) {
  const response = await request(path).catch(() => {
    throw new ImagePollPending('fal queue unavailable')
  })
  if (response.status === 429 || response.status >= 500)
    throw new ImagePollPending('fal queue temporarily unavailable')
  if (!response.ok) throw new ImageRequiresSupport('fal task read failed (' + response.status + ')')
  return response.json()
}

export async function pollNanoBananaTask(taskId: string) {
  if (!/^fal:[a-zA-Z0-9_-]+$/.test(taskId))
    throw new ImageRequiresSupport('Cannot resume a pre-migration task through fal')
  // Both edit and text requests use the base model queue for retrieval.
  const path = '/requests/' + taskId.slice(4)
  const deadline = Date.now() + 100_000
  while (Date.now() < deadline) {
    const { status, error } = await readTask(path + '/status')
    if (error) throw new ImageRequiresSupport('fal returned a task error')
    if (status === 'COMPLETED') {
      const { images, usage } = await readTask(path) as {
        images?: { url: string }[]
        usage?: { cost?: number; input_tokens?: number; output_image_tokens?: number }
      }
      const prefix = 'data:image/png;base64,'
      const url = images?.[0]?.url
      if (images?.length !== 1 || !url?.startsWith(prefix) || url.length <= prefix.length)
        throw new ImageRequiresSupport('fal did not return one inline PNG')
      if (typeof usage?.cost === "number") console.info("[fal] Nano Banana 3 cost (USD)", usage.cost)
      return {
        imageBase64: url.slice(prefix.length),
        mimeType: 'image/png',
        provider: 'fal',
        model: NANO_BANANA_MODEL,
        usage,
      }
    }
    if (status !== 'IN_QUEUE' && status !== 'IN_PROGRESS')
      throw new ImageRequiresSupport('Unknown fal task state')
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw new ImagePollPending('fal task is still running')
}
