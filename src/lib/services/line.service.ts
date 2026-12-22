import { createHmac, timingSafeEqual } from 'node:crypto'
import { configuredLiffId } from '@/src/lib/line-liff'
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
const sheetLifetime = 5 * minute
const sheetCode = /^set-[\w-]{27}$/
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
  if (sheetCode.test(code)) return ['line/' + code + '.png']
  return ['line/' + code + '.png', 'line/' + code + '-preview.png']
}

function checkOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || (origin !== new URL(request.url).origin && origin !== getAppUrl())) {
    throw new LineError(403, 'Invalid origin')
  }
}

async function sheetFile(request: Request) {
  const body = await readLimited(request, 3.75 * 1024 * 1024)
  const width = maxWidth * 4
  const height = maxHeight * 2
  const invalid = new LineError(400, 'Expected eight transparent PNG stickers')
  // Some PNG decoders silently read only the first frame of an APNG.
  if (
    body.length < 33 ||
    body.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
    body.readUInt32BE(16) !== width ||
    body.readUInt32BE(20) !== height ||
    body[24] !== 8 ||
    body[25] !== 6
  )
    throw invalid
  let offset = 8
  while (offset + 12 <= body.length) {
    const chunk = body.toString('latin1', offset + 4, offset + 8)
    const length = body.readUInt32BE(offset)
    offset += length + 12
    if (chunk === 'acTL' || chunk === 'fcTL' || chunk === 'fdAT' || offset > body.length) throw invalid
    if (chunk === 'IEND') break
  }
  if (offset !== body.length || body.toString('latin1', offset - 8, offset - 4) !== 'IEND') throw invalid
  const raw = { width, height, channels: 4 as const }
  const pixels = await sharp(body, { limitInputPixels: width * height, failOn: 'warning' })
    .raw()
    .toBuffer()
    .catch(() => null)
  if (!pixels || pixels.length !== width * height * 4) throw invalid

  const coverage = new Uint8Array(8)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const cell = Math.floor(y / maxHeight) * 4 + Math.floor(x / maxWidth)
      if (pixels[i + 3]) coverage[cell] |= 1
      else {
        coverage[cell] |= 2
        pixels[i] = pixels[i + 1] = pixels[i + 2] = 0
      }
    }
  }
  if (coverage.some(mask => mask !== 3)) throw invalid
  return sharp(pixels, { raw }).png().toBuffer()
}

async function stickerFiles(request: Request) {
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

  return [sticker, preview]
}

async function storeSticker(request: Request, secret: string, prefix: '' | 'liff-' | 'set-') {
  checkOrigin(request)
  if (request.headers.get('content-type') !== 'image/png') throw new LineError(415, 'Expected a PNG sticker')
  const files = prefix === 'set-' ? [await sheetFile(request)] : await stickerFiles(request)
  const session = await getOrCreateSession()
  const now = Date.now()
  // The unique storage paths reserve one transfer per mode and session per 10 seconds.
  const code =
    prefix +
    createHmac('sha256', secret)
      .update(prefix + 'pickup/' + session.id + '/' + Math.floor(now / 10_000))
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
    files.map(async (file, index) => {
      const { error } = await bucket.upload(paths[index], file, {
        contentType: 'image/png',
        upsert: false,
        cacheControl: '0',
      })
      if (error) throw new Error('LINE upload failed')
    })
  )
  return { code, expiresAt: now + pickup }
}

export async function prepareLineImage(request: Request) {
  const channel = lineChannel()
  if (!channel) throw new LineError(503, 'LINE is unavailable')
  const { code, expiresAt } = await storeSticker(request, channel.secret, '')
  const url =
    'https://line.me/R/oaMessage/' +
    encodeURIComponent(channel.id) +
    '/?' +
    encodeURIComponent('AI Stickies ' + code)
  return { url, expiresAt }
}

async function claimSticker(code: string) {
  const paths = storagePaths(code)
  const db = createAdminClient()
  const { data: pending, error: lookupError } = await db
    .from('pending_uploads')
    .select('storage_path,expires_at')
    .in('storage_path', paths)
    .eq('cleaning', false)
  if (lookupError) throw new Error('LINE transfer unavailable')
  const expires = pending?.[0]?.expires_at
  if (
    pending?.length !== paths.length ||
    !expires ||
    Date.parse(expires) <= Date.now() + retention - pickup
  ) {
    return
  }

  // Sign before claiming so a temporary Storage failure cannot consume the pickup.
  const lifetime = sheetCode.test(code) ? sheetLifetime : signedLifetime
  const [originalContentUrl, previewImageUrl] = await Promise.all(
    paths.map(path => getSignedUrl(db, storageConfig.uploadBucket, path, lifetime / 1000))
  )
  const now = Date.now()
  if (Date.parse(expires) <= now + retention - pickup) return
  const claimed = new Date(now + lifetime + minute).toISOString()
  const { data, error } = await db
    .from('pending_uploads')
    .update({ expires_at: claimed })
    .in('storage_path', paths)
    .eq('cleaning', false)
    .eq('expires_at', expires)
    .select('storage_path')
  if (error) throw new Error('LINE transfer unavailable')
  if (data?.length !== paths.length) return

  return { db, paths, expires, claimed, message: { type: 'image', originalContentUrl, previewImageUrl } }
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
  const transfer = await claimSticker(code)
  if (!transfer) {
    if (event.deliveryContext?.isRedelivery === false) {
      const response = await sendReply(token, event.replyToken, {
        type: 'text',
        text: 'Get a new code in AI Stickies.\n請回 AI Stickies 取得新代碼。\nAI Stickiesで新しいコードを取得してください。\nขอรหัสใหม่ใน AI Stickies',
      })
      if (!response.ok) throw new Error('LINE reply failed')
    }
    return
  }

  const { db, paths, expires, claimed, message } = transfer
  // A timeout or gateway failure may follow delivery. Only a definite rejection can reopen a code.
  const result = await sendReply(token, event.replyToken, message)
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
    const results = await Promise.allSettled(
      events.slice(i, i + 5).map(event => answer(event, channel.token))
    )
    if (results.some(result => result.status === 'rejected')) failed = true
  }
  if (failed) throw new Error('A LINE reply failed')
}

export async function preparePicker(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret || !configuredLiffId()) throw new LineError(503, 'LINE is unavailable')
  const params = new URL(request.url).searchParams
  if (params.has('sheet')) return storeSticker(request, secret, 'set-')
  let code: string
  if (request.headers.get('content-type') === 'text/plain') {
    checkOrigin(request)
    code = (await readLimited(request, 32)).toString()
    if (!sheetCode.test(code) && !/^liff-[\w-]{27}$/.test(code)) throw new LineError(400, 'Invalid code')
  } else {
    const transfer = await storeSticker(request, secret, 'liff-')
    if (params.has('launch')) return transfer
    code = transfer.code
  }
  const claimed = await claimSticker(code)
  if (!claimed) throw new LineError(410, 'Expired code')
  const expiresAt = Date.parse(claimed.claimed) - minute
  if (sheetCode.test(code)) return { sheetUrl: claimed.message.originalContentUrl, expiresAt }
  return { message: claimed.message, expiresAt }
}
