// @vitest-environment node
import { createHmac } from 'node:crypto'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { POST as handoff } from '@/app/api/line/handoff/route'
import { POST as liff } from '@/app/api/line/liff/route'
import { POST as webhook } from '@/app/api/line/webhook/route'
import { createAdminClient } from '@/src/lib/supabase/admin'

vi.mock('@/src/lib/services/session.service', () => ({
  getOrCreateSession: async () => ({ id: 'session-fixture' }),
}))

const secret = 'fixture-channel'
const testApp = 'https://test.invalid'
const storage = 'https://storage.invalid'
const replies: Request[] = []
const uploads = new Map<string, Buffer>()
const pending = new Map<string, string>()
let failSigning = false
let replyStatus = 200
let timeout = false

async function transfer(file?: Buffer, origin = testApp, path = 'handoff') {
  const image =
    file ??
    (await sharp({
      create: { width: 370, height: 320, channels: 4, background: '#00000000' },
    })
      .composite([{ input: { create: { width: 160, height: 175, channels: 4, background: '#cad148' } } }])
      .png()
      .toBuffer())
  const handler = path === 'handoff' ? handoff : liff
  return handler(
    new Request(testApp + '/api/line/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'image/png' },
      body: new Uint8Array(image),
    })
  )
}

function deliver(
  text?: string,
  options: { secret?: string; group?: boolean; redelivery?: boolean; extra?: string } = {}
) {
  const events =
    text === undefined
      ? []
      : [
          {
            type: 'message',
            mode: 'active',
            replyToken: 'token-from-line',
            deliveryContext: { isRedelivery: options.redelivery },
            source: { type: options.group ? 'group' : 'user' },
            message: { type: 'text', text },
          },
        ]
  if (options.extra)
    events.push({ ...events[0], replyToken: 'second-token', message: { type: 'text', text: options.extra } })
  const body = JSON.stringify({ events }, null, 2)
  const sig = createHmac('sha256', options.secret ?? secret)
    .update(body)
    .digest('base64')
  return webhook(
    new Request(testApp + '/api/line/webhook', {
      method: 'POST',
      body,
      headers: { 'x-line-signature': sig },
    })
  )
}

beforeEach(() => {
  pending.clear()
  failSigning = false
  replyStatus = 200
  timeout = false
  vi.stubEnv('CRON_SECRET', 'fixture-cleanup')
  uploads.clear()
  replies.length = 0
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubEnv('LINE_BOT_ID', '@stickies-test')
  vi.stubEnv('LINE_CHANNEL_SECRET', secret)
  vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'fixture-token')
  // Use real Storage and PostgREST clients against a test transport. No live credentials or messages.
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    if (url.href === 'https://api.line.me/v2/bot/message/reply') {
      replies.push(request)
      if (timeout) throw new Error('Network timed out after send')
      return Response.json({}, { status: replyStatus })
    }
    if (url.origin !== storage) throw new Error('Unexpected HTTP request')
    if (url.pathname === '/rest/v1/pending_uploads') {
      const data = request.method === 'GET' ? null : await request.json()
      if (request.method === 'POST') {
        if (data.some((row: { storage_path: string }) => pending.has(row.storage_path)))
          return Response.json({ code: '23505' }, { status: 409 })
        for (const row of data) pending.set(row.storage_path, row.expires_at)
        return new Response(null, { status: 201 })
      }
      const expected = url.searchParams.get('expires_at')?.slice(3)
      const matches = Array.from(pending).filter(
        ([key, expires]) =>
          url.searchParams.get('storage_path')?.includes(key) && (!expected || expires === expected)
      )
      if (request.method === 'GET')
        return Response.json(matches.map(([storage_path, expires_at]) => ({ storage_path, expires_at })))
      for (const [key] of matches) pending.set(key, data.expires_at)
      return Response.json(matches.map(([storage_path]) => ({ storage_path })))
    }
    if (url.pathname.startsWith('/storage/v1/object/sign/')) {
      const path = url.pathname.split('/line/')[1]
      if (failSigning) {
        failSigning = false
        return Response.json({ message: 'Temporary signing failure' }, { status: 400 })
      }
      if (!uploads.has(path)) return new Response(null, { status: 404 })
      return Response.json({ signedURL: '/signed/' + path + '?token=fixture' })
    }
    if (url.pathname.startsWith('/storage/v1/object/')) {
      uploads.set(url.pathname.split('/line/')[1], Buffer.from(await request.arrayBuffer()))
      return Response.json({ Key: url.pathname })
    }
    throw new Error('Unknown storage path')
  })
  vi.mocked(createAdminClient).mockReturnValue(
    createClient(storage, 'fixture-key', { auth: { persistSession: false } })
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('accepts LINE verification, refuses unauthenticated webhooks and ignores unrelated messages', async () => {
  expect((await deliver()).status).toBe(200)
  expect((await deliver('hello', { secret: 'other' })).status).toBe(401)
  expect((await deliver('hello')).status).toBe(200)
  expect(replies).toHaveLength(0)
})

it('rejects other origins, oversized payloads, invalid images and missing credentials before storage', async () => {
  expect((await transfer(undefined, 'https://elsewhere.invalid')).status).toBe(403)
  expect((await transfer(Buffer.alloc(301 * 1024))).status).toBe(413)
  expect((await transfer(Buffer.from('not a png'))).status).toBe(400)
  vi.stubEnv('CRON_SECRET', '')
  expect((await transfer()).status).toBe(503)
  vi.stubEnv('CRON_SECRET', 'fixture-cleanup')
  vi.stubEnv('LINE_CHANNEL_SECRET', '')
  expect((await transfer()).status).toBe(503)
  expect(pending.size).toBe(0)
  expect(uploads.size).toBe(0)
})

it('sends the verified image once in a private chat, with an independently signed, smaller preview', async () => {
  const res = await transfer()
  expect(res.status).toBe(200)
  const { url } = await res.json()
  expect(url).toMatch(/^https:\/\/line\.me\/R\/oaMessage\/%40stickies-test\/\?AI%20Stickies%20/)
  const text = decodeURIComponent(new URL(url).search.slice(1))
  expect(text).not.toContain('session-fixture')
  expect((await transfer()).status).toBe(429)
  await deliver(text, { group: true })
  await deliver(text, { secret: 'wrong' })
  expect(replies).toHaveLength(0)
  expect((await deliver(text)).status).toBe(200)
  await deliver(text, { redelivery: true })
  expect(replies).toHaveLength(1)
  expect(replies[0].headers.get('authorization')).toBe('Bearer fixture-token')
  const { replyToken, messages } = await replies[0].json()
  expect(replyToken).toBe('token-from-line')
  expect(messages).toHaveLength(1)
  expect(messages[0].type).toBe('image')
  for (const [field, width, height] of [
    ['originalContentUrl', 370, 320],
    ['previewImageUrl', 185, 160],
  ] as const) {
    const url = new URL(messages[0][field])
    expect(url.origin).toBe(storage)
    expect(url.searchParams.has('token')).toBe(true)
    const stored = uploads.get(url.pathname.split('/').at(-1)!)!
    expect(await sharp(stored).metadata()).toMatchObject({ width, height, format: 'png', hasAlpha: true })
    expect((await sharp(stored).stats()).isOpaque).toBe(false)
  }
})

it('expires unused pickup codes even before the scheduled storage cleanup', async () => {
  const { url } = await (await transfer()).json()
  vi.setSystemTime(Date.now() + 16 * 60_000)
  await deliver(decodeURIComponent(new URL(url).search.slice(1)), { redelivery: false })
  expect(replies).toHaveLength(1)
  expect((await replies[0].json()).messages).toEqual([
    { type: 'text', text: expect.stringContaining('new code') },
  ])
})

it('retries a rejected request but never double-sends a concurrent or ambiguous pickup', async () => {
  const { url } = await (await transfer()).json()
  const text = decodeURIComponent(new URL(url).search.slice(1))
  replyStatus = 429
  expect((await deliver(text)).status).toBe(503)
  expect(replies).toHaveLength(1)
  replyStatus = 200
  await Promise.all([deliver(text, { redelivery: true }), deliver(text, { redelivery: true })])
  expect(replies).toHaveLength(2)
  vi.setSystemTime(Date.now() + 12_000)
  const next = await (await transfer()).json()
  const second = decodeURIComponent(new URL(next.url).search.slice(1))
  timeout = true
  expect((await deliver(second)).status).toBe(503)
  timeout = false
  await deliver(second, { redelivery: true })
  expect(replies).toHaveLength(3)
  vi.setSystemTime(Date.now() + 12_000)
  const third = decodeURIComponent(new URL((await (await transfer()).json()).url).search.slice(1))
  replyStatus = 504
  expect((await deliver(third)).status).toBe(503)
  replyStatus = 200
  await deliver(third, { redelivery: true })
  expect(replies).toHaveLength(4)
})

it('finishes unrelated events and accepts redelivery after a transient signing failure', async () => {
  const first = await (await transfer()).json()
  vi.setSystemTime(Date.now() + 12_000)
  const second = await (await transfer()).json()
  const text = decodeURIComponent(new URL(first.url).search.slice(1))
  const extra = decodeURIComponent(new URL(second.url).search.slice(1))
  failSigning = true
  expect((await deliver(text, { extra })).status).toBe(503)
  expect(replies).toHaveLength(1)
  expect((await deliver(text, { extra, redelivery: true })).status).toBe(200)
  expect(replies).toHaveLength(2)
  const recipients = await Promise.all(replies.map(async reply => (await reply.json()).replyToken))
  expect(recipients.sort()).toEqual(['second-token', 'token-from-line'])
})

function redeem(code: string, origin = testApp) {
  return liff(
    new Request(testApp + '/api/line/liff', {
      method: 'POST',
      body: code,
      headers: { origin, 'content-type': 'text/plain' },
    })
  )
}

it('moves a single PNG into LIFF exactly once without bot credentials or any message send', async () => {
  vi.stubEnv('NEXT_PUBLIC_LINE_LIFF_ID', '1234567890-Fixture')
  vi.stubEnv('LINE_CHANNEL_SECRET', '')
  const res = await transfer(undefined, testApp, 'liff?launch')
  expect(res.headers.get('cache-control')).toContain('no-store')
  const { code, expiresAt } = await res.json()
  expect(code).toMatch(/^liff-[\w-]{27}$/)
  expect(expiresAt).toBe(Date.now() + 15 * 60_000)
  expect((await redeem(code.slice(5))).status).toBe(400)
  expect((await redeem(code, 'https://elsewhere.invalid')).status).toBe(403)
  failSigning = true
  expect((await redeem(code)).status).toBe(503)
  const claims = await Promise.all([redeem(code), redeem(code)])
  expect(claims.map(res => res.status).sort()).toEqual([200, 410])
  const { message, expiresAt: expiry } = await claims.find(res => res.ok)!.json()
  expect(expiry).toBe(Date.now() + 20 * 60_000)
  expect(message).toEqual({
    type: 'image',
    originalContentUrl: expect.stringContaining(code + '.png?token=fixture'),
    previewImageUrl: expect.stringContaining(code + '-preview.png?token=fixture'),
  })
  expect(replies).toHaveLength(0)
})

it('expires unused LIFF links and validates direct picker uploads', async () => {
  vi.stubEnv('NEXT_PUBLIC_LINE_LIFF_ID', '')
  expect((await transfer(undefined, testApp, 'liff')).status).toBe(503)
  vi.stubEnv('NEXT_PUBLIC_LINE_LIFF_ID', '1234567890-Fixture')
  expect((await transfer(Buffer.from('bad'), testApp, 'liff')).status).toBe(400)
  const { code } = await (await transfer(undefined, testApp, 'liff?launch')).json()
  expect((await transfer(undefined, testApp, 'liff')).status).toBe(429)
  vi.setSystemTime(Date.now() + 16 * 60_000)
  expect((await redeem(code)).status).toBe(410)
  const direct = await transfer(undefined, testApp, 'liff')
  expect((await direct.json()).message.type).toBe('image')
  expect(replies).toHaveLength(0)
})

async function sheet(count = 8, opaque = false) {
  return sharp({
    create: { width: 1480, height: 640, channels: 4, background: opaque ? '#111111' : '#00000000' },
  })
    .composite(
      Array.from({ length: count }, (_, index) => ({
        input: { create: { width: 180, height: 160, channels: 4 as const, background: '#ffff66' } },
        left: 370 * (index % 4) + 80,
        top: 320 * Math.floor(index / 4) + 60,
      }))
    )
    .withMetadata()
    .png()
    .toBuffer()
}

it('stores one clean eight-image sheet with one-time pickup and a five-minute signed URL', async () => {
  vi.stubEnv('NEXT_PUBLIC_LINE_LIFF_ID', '1234567890-Fixture')
  vi.stubEnv('LINE_CHANNEL_SECRET', '')
  const image = await sheet()
  const response = await transfer(image, testApp, 'liff?sheet')
  expect(response.status).toBe(200)
  const { code, expiresAt } = await response.json()
  expect(code).toMatch(/^set-[\w-]{27}$/)
  expect(expiresAt).toBe(Date.now() + 15 * 60_000)
  expect(uploads.size).toBe(1)
  expect(pending.size).toBe(1)
  const file = uploads.get(code + '.png')!
  const info = await sharp(file).metadata()
  expect(info).toMatchObject({ width: 1480, height: 640, channels: 4, format: 'png' })
  expect(info.exif).toBeUndefined()
  expect(info.icc).toBeUndefined()
  expect((await transfer(image, testApp, 'liff?sheet')).status).toBe(429)
  expect((await redeem('liff-' + code.slice(4))).status).toBe(410)
  const claims = await Promise.all([redeem(code), redeem(code)])
  expect(claims.map(res => res.status).sort()).toEqual([200, 410])
  expect(await claims.find(res => res.ok)!.json()).toEqual({
    sheetUrl: expect.stringContaining(code + '.png?token=fixture'),
    expiresAt: Date.now() + 5 * 60_000,
  })
  vi.setSystemTime(Date.now() + 20_000)
  const other = await (await transfer(image, testApp, 'liff?sheet')).json()
  vi.setSystemTime(Date.now() + 16 * 60_000)
  expect((await redeem(other.code)).status).toBe(410)
  expect(replies).toHaveLength(0)
})

it('rejects oversized, invalid, animated, opaque and incomplete sheets before reserving storage', async () => {
  vi.stubEnv('NEXT_PUBLIC_LINE_LIFF_ID', '1234567890-Fixture')
  const upload = (image?: Buffer) => transfer(image, testApp, 'liff?sheet')
  expect((await upload(Buffer.alloc(3.75 * 1024 * 1024 + 1))).status).toBe(413)
  const image = await sheet()
  const animation = Buffer.concat([
    image.subarray(0, 33),
    Buffer.from('000000086163544c000000020000000000000000', 'hex'),
    image.subarray(33),
  ])
  for (const bad of [
    undefined,
    Buffer.from('fake'),
    image.subarray(0, -1),
    animation,
    await sheet(7),
    await sheet(8, true),
  ]) {
    expect((await upload(bad)).status).toBe(400)
  }
  expect(uploads.size).toBe(0)
  expect(pending.size).toBe(0)
})
