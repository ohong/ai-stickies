import { createHmac, timingSafeEqual } from 'node:crypto'
import sharp from 'sharp'
import { LINE_SPECS } from '@/src/constants/line-specs'
import { getAppUrl, storageConfig } from '@/src/lib/config'
import { lineChannel } from '@/src/lib/line-channel'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { getSignedUrl } from '@/src/lib/utils/storage'
import { getOrCreateSession } from './session.service'
import { processForLine } from './image-processing.service'

const minute = 60_000
const pickup = 15 * minute
const retention = 60 * minute
const signedLifetime = 20 * minute
const { maxWidth, maxHeight } = LINE_SPECS.sticker

export class LineError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

async function readLimited(request: Request, limit: number) {
  const reader = request.body?.getReader()
  if (!reader) throw new LineError(400, 'Missing request body')
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return Buffer.concat(parts)
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      throw new LineError(413, 'File too large')
    }
    parts.push(value)
  }
}

function storagePaths(code: string) {
  return ['line/' + code + '.png', 'line/' + code + '-preview.png']
}

export async function prepareLineImage(request: Request) {
  const channel = lineChannel()
  if (!channel) throw new LineError(503, 'LINE is unavailable')
  const origin = request.headers.get('origin')
  if (!origin || (origin !== new URL(request.url).origin && origin !== getAppUrl())) {
    throw new LineError(403, 'Invalid origin')
  }
  if (request.headers.get('content-type') !== 'image/png') throw new LineError(415, 'Expected a PNG sticker')
  const body = await readLimited(request, 300 * 1024)
  const info = await sharp(body, { limitInputPixels: maxWidth * maxHeight })
    .metadata()
    .catch(() => null)
  if (
    info?.format !== 'png' ||
    info.width !== maxWidth ||
    info.height !== maxHeight ||
    !info.hasAlpha ||
    (info.pages ?? 1) > 1
  ) {
    throw new LineError(400, 'Invalid sticker format')
  }
  const sticker = await processForLine(body).catch(() => null)
  if (!sticker) throw new LineError(400, 'Invalid sticker image')
  const preview = await sharp(sticker)
    .resize(maxWidth / 2, maxHeight / 2)
    .png()
    .toBuffer()

  const session = await getOrCreateSession()
  const now = Date.now()
  // One opaque code per session per 10 seconds. The unique storage path reserves both files atomically.
  const code = createHmac('sha256', channel.secret)
    .update('pickup/' + session.id + '/' + Math.floor(now / 10_000))
    .digest('base64url')
    .slice(0, 27)
  const paths = storagePaths(code)
  const db = createAdminClient()
  const { error } = await db.from('pending_uploads').insert(
    paths.map(storage_path => ({
      storage_path,
      expires_at: new Date(now + retention).toISOString(),
    }))
  )
  if (error?.code === '23505') throw new LineError(429, 'Try again in 10 seconds')
  if (error) throw new Error('LINE transfer unavailable')
  const bucket = db.storage.from(storageConfig.uploadBucket)
  await Promise.all(
    [sticker, preview].map(async (file, index) => {
      const { error } = await bucket.upload(paths[index], file, {
        contentType: 'image/png',
        upsert: false,
        cacheControl: '0',
      })
      if (error) throw new Error('LINE upload failed')
    })
  )
  const url =
    'https://line.me/R/oaMessage/' +
    encodeURIComponent(channel.id) +
    '/?' +
    encodeURIComponent('AI Stickies ' + code)
  return { url, expiresAt: now + pickup }
}

interface Event {
  type?: string
  mode?: string
  source?: { type?: string }
  message?: { type?: string; text?: string }
  replyToken?: string
  deliveryContext?: { isRedelivery?: boolean }
}

function sendReply(token: string, replyToken: string, message: object) {
  return fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ replyToken, messages: [message] }),
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  })
}

async function answer(event: Event, token: string) {
  if (
    event?.type !== 'message' ||
    event.mode === 'standby' ||
    event.source?.type !== 'user' ||
    event.message?.type !== 'text' ||
    typeof event.message.text !== 'string' ||
    !event.replyToken
  )
    return
  const code = /^AI Stickies ([\w-]{27})$/.exec(event.message.text.trim())?.[1]
  if (!code) return
  const paths = storagePaths(code)
  const db = createAdminClient()
  const { data: pending, error: lookupError } = await db
    .from('pending_uploads')
    .select('storage_path,expires_at')
    .in('storage_path', paths)
    .eq('cleaning', false)
  if (lookupError) throw new Error('LINE transfer unavailable')
  const expires = pending?.[0]?.expires_at
  if (pending?.length !== 2 || !expires || Date.parse(expires) <= Date.now() + retention - pickup) {
    if (event.deliveryContext?.isRedelivery === false) {
      const response = await sendReply(token, event.replyToken, {
        type: 'text',
        text: 'Get a new code in AI Stickies.\n請回 AI Stickies 取得新代碼。\nAI Stickiesで新しいコードを取得してください。',
      })
      if (!response.ok) throw new Error('LINE reply failed')
    }
    return
  }

  // Sign before claiming so a temporary Storage failure cannot consume the pickup.
  const [originalContentUrl, previewImageUrl] = await Promise.all(
    paths.map(path => getSignedUrl(db, storageConfig.uploadBucket, path, signedLifetime / 1000))
  )
  const now = Date.now()
  if (Date.parse(expires) <= now + retention - pickup) return
  const claimed = new Date(now + signedLifetime + minute).toISOString()
  const { data, error } = await db
    .from('pending_uploads')
    .update({ expires_at: claimed })
    .in('storage_path', paths)
    .eq('cleaning', false)
    .eq('expires_at', expires)
    .select('storage_path')
  if (error) throw new Error('LINE transfer unavailable')
  if (data?.length !== 2) return

  // A timeout or gateway failure may follow delivery. Only a definite rejection can reopen a code.
  const result = await sendReply(token, event.replyToken, { type: 'image', originalContentUrl, previewImageUrl })
  if (result.ok) return
  if ([400, 401, 403, 413, 415, 429].includes(result.status)) {
    await db
      .from('pending_uploads')
      .update({ expires_at: expires })
      .in('storage_path', paths)
      .eq('cleaning', false)
      .eq('expires_at', claimed)
      .throwOnError()
  }
  throw new Error('LINE reply failed')
}

export async function receiveLineEvents(request: Request) {
  const channel = lineChannel()
  if (!channel) throw new LineError(503, 'LINE is unavailable')
  const body = await readLimited(request, 2 * 1024 * 1024)
  const signature = Buffer.from(request.headers.get('x-line-signature') ?? '')
  const expected = Buffer.from(createHmac('sha256', channel.secret).update(body).digest('base64'))
  if (signature.length !== expected.length || !timingSafeEqual(signature, expected))
    throw new LineError(401, 'Invalid signature')
  let events: Event[]
  try {
    const payload = JSON.parse(body.toString('utf8'))
    if (!Array.isArray(payload?.events)) throw new Error()
    events = payload.events
  } catch {
    throw new LineError(400, 'Invalid webhook')
  }
  let failed = false
  for (let i = 0; i < events.length; i += 5) {
    const results = await Promise.allSettled(events.slice(i, i + 5).map(event => answer(event, channel.token)))
    if (results.some(result => result.status === 'rejected')) failed = true
  }
  if (failed) throw new Error('A LINE reply failed')
}
