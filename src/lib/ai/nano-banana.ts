import sharp from 'sharp'
import { ImagePollPending } from './image-poll-pending'
import { ImageRequiresSupport } from './image-requires-support'

const API = 'https://generativelanguage.googleapis.com/v1beta/interactions'
export const NANO_BANANA_MODEL = 'gemini-nano-banana-3'

function request(path = '', body?: object) {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('GEMINI_API_KEY not configured')

  return fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'x-goog-api-key': key,
      'Api-Revision': '2026-05-20',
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

  const response = await request('', {
    model: NANO_BANANA_MODEL,
    background: true,
    system_instruction:
      'Return exactly one isolated messaging sticker on a true transparent background, centered with clear margins and no exterior shadows. Preserve the reference character’s identity and distinguishing details. Include lettering only when explicitly requested.',
    input: [
      ...(reference ? [{ type: 'image', mime_type: 'image/png', data: reference.toString('base64') }] : []),
      { type: 'text', text: description.slice(0, 1900) },
    ],
    generation_config: { thinking_level: 'minimal' },
    response_format: {
      type: 'image',
      mime_type: 'image/png',
      background: 'transparent',
      aspect_ratio: '1:1',
      image_size: '1K',
    },
  })

  if (!response.ok) throw new Error(`Nano Banana submission failed (${response.status})`)
  const submitted = await response.json() as { id?: string }
  if (!submitted.id) throw new Error('Nano Banana submission did not return a task ID')
  return submitted.id
}

interface Interaction {
  status: string
  steps?: { type: string; content?: { type: string; data?: string; mime_type?: string }[] }[]
  usage?: {
    total_input_tokens?: number
    total_output_tokens?: number
    total_thought_tokens?: number
    output_tokens_by_modality?: { modality: string; tokens: number }[]
  }
}

export async function pollNanoBananaTask(taskId: string) {
  const deadline = Date.now() + 100_000
  while (Date.now() < deadline) {
    const response = await request(`/${encodeURIComponent(taskId)}`).catch(() => {
      throw new ImagePollPending('Nano Banana status is temporarily unavailable')
    })
    if (response.status === 429 || response.status >= 500)
      throw new ImagePollPending('Nano Banana status is temporarily unavailable')
    if (!response.ok) throw new ImageRequiresSupport(`Nano Banana status read failed (${response.status})`)

    const interaction = await response.json() as Interaction
    if (interaction.status === 'completed') {
      const images = interaction.steps
        ?.filter((step) => step.type === 'model_output')
        .flatMap((step) => step.content ?? [])
        .filter((content) => content.type === 'image') ?? []
      const image = images[0]
      if (images.length !== 1 || !image.data || image.mime_type !== 'image/png')
        throw new ImageRequiresSupport('Nano Banana did not return one PNG')
      return {
        imageBase64: image.data,
        mimeType: image.mime_type,
        provider: 'gemini',
        model: NANO_BANANA_MODEL,
        usage: interaction.usage,
      }
    }

    if (interaction.status !== 'in_progress' && interaction.status !== 'queued')
      throw new ImageRequiresSupport(`Nano Banana generation ended (${interaction.status})`)
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw new ImagePollPending('Nano Banana task is still running')
}
