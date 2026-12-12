/** Exercise the release against local Supabase, fixture images and signed Stripe test events. */
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { readFile, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import Stripe from 'stripe'
import { verifyImageArchive } from './fixtures/local-exports'
import { localMagicLink } from './fixtures/local-auth'

const base = process.env.LIVE_E2E_URL
if (base !== 'http://localhost:34681' ||
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:55341' ||
    process.env.RUNWAY_API_KEY !== 'local-fixture' ||
    process.env.STRIPE_WEBHOOK_SECRET !== 'whsec_local_fixture') {
  throw new Error('Run bash scripts/verify-local-release.sh with the local Supabase stack')
}
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
)
const email = `release-${randomUUID()}@example.com`
const password = randomUUID() + randomUUID()
const { data: created, error: createError } = await admin.auth.admin.createUser(
  { email, password, email_confirm: true }
)
if (createError || !created.user) throw createError ?? new Error('No test user')
const userId = created.user.id
const jar = new Map<string, string>()
const client = createServerClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
    cookies: {
      getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
      setAll: (cs) => cs.forEach((c) => jar.set(c.name, c.value)),
    },
  }
)
let sessionId: string | undefined
let generationId: string | undefined
async function api(path: string, init?: RequestInit) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      ...init?.headers,
      Cookie: Array.from(jar, ([k, v]) => `${k}=${v}`).join('; '),
    },
  })
  for (const cookie of response.headers.getSetCookie()) {
    const [pair] = cookie.split(';')
    const at = pair.indexOf('=')
    jar.set(pair.slice(0, at), pair.slice(at + 1))
  }
  return response
}
async function json(path: string, body?: unknown) {
  const r = await api(
    path,
    body === undefined
      ? undefined
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
  )
  const data = await r.json()
  if (!r.ok) throw new Error(`${path}: ${r.status} ${JSON.stringify(data)}`)
  return data
}
try {
  const form = new FormData()
  form.set(
    'file',
    new File(
      [await readFile('public/stickers/chibi/01.png')],
      'reference.png',
      { type: 'image/png' }
    )
  )
  const file = form.get('file') as File
  const metadata = {
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
  }
  const ticket = await json('/api/upload', {
    action: 'initiate',
    ...metadata,
  })
  const stored = await client.storage
    .from('uploads')
    .uploadToSignedUrl(ticket.storagePath, ticket.token, file)
  if (stored.error) throw stored.error
  const upload = await json('/api/upload', {
    action: 'complete',
    ...metadata,
    storagePath: ticket.storagePath,
  })

  sessionId = upload.sessionId
  console.log('Upload passed')
  const started = Date.now()
  const queued = await json('/api/generate/previews', {
    uploadId: upload.uploadId,
    language: 'en',
    styleDescription:
      'The reference character, with dark hair and a white shirt',
  })
  generationId = queued.generationId
  let previews
  do {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    previews = await json(`/api/generations/${generationId}`)
  } while (
    previews.generation.status === 'processing' &&
    Date.now() - started < 300000
  )
  if (previews.previews.length !== 5)
    throw new Error(`Expected five previews, got ${previews.previews.length}`)
  console.log(
    'Five previews passed in',
    Math.round((Date.now() - started) / 1000),
    'seconds'
  )
  const selected =
    previews.previews.find(
      (p: { fidelityLevel: string }) => p.fidelityLevel === 'chibi'
    ) ?? previews.previews[0]
  {
    const { data: destination } = await admin
      .rpc('ensure_account_session', { p_user: userId, p_limit: 10 })
      .throwOnError()
    const next =
      '/create/styles?generationId=' + generationId + '&selected=' + selected.id
    const result = await client.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo:
          base + '/auth/callback?next=' + encodeURIComponent(next),
      },
    })
    if (result.error) throw result.error
    const callback = await api(await localMagicLink(email), {
      redirect: 'manual',
    })
    if (callback.headers.get('location') !== base + next)
      throw new Error('Sign-in lost the selected style')
    const session = await json('/api/session')
    if (
      !session.data.signedIn ||
      !session.data.history.some(
        (g: { generationId: string }) => g.generationId === generationId
      ) ||
      session.data.sessionId !== destination
    )
      throw new Error(
        'Returning account could not resume its anonymous preview'
      )
    const history = await json('/api/session?images=1')
    const cover = history.data.history.find(
      (item: { generationId: string }) => item.generationId === generationId
    )?.cover
    if (!cover || history.data.latestUpload || new URL(cover).origin !== process.env.NEXT_PUBLIC_SUPABASE_URL)
      throw new Error('Private history did not return a signed sticker cover')
    const image = await fetch(cover)
    if (!image.ok || !image.headers.get('content-type')?.startsWith('image/'))
      throw new Error('History cover could not be displayed')
    await image.arrayBuffer()
    sessionId = destination
    console.log(
      'Magic-link sign-in restored the anonymous preview and selection'
    )
  }
  const deniedPack = await api('/api/generate/packs', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ generationId, previewId: selected.id, selectedStyleIds: [selected.id] }),
  })
  if (deniedPack.ok) throw new Error('Unpaid generation was accepted')
  const { data: order } = await admin.rpc('reserve_sticker_pack_order', {
    p_generation: generationId, p_preview: selected.id, p_user: userId,
  }).throwOnError()
  const pending = await json(`/api/generations/${generationId}/results`)
  if (!pending.orders.some((o: { orderId: string; purchaseStatus: string }) =>
    o.orderId === order && o.purchaseStatus === 'unpaid')) {
    throw new Error('Unbound reservation was considered a payment')
  }
  const checkout = 'cs_test_' + randomUUID()
  await admin.rpc('bind_sticker_pack_checkout', {
    p_order: order, p_checkout: checkout,
  }).throwOnError()
  const checkoutHistory = await json('/api/session?images=1')
  if (!checkoutHistory.data.history.some((row: { generationId: string; stage: string }) =>
    row.generationId === generationId && row.stage === 'checkout')) throw new Error('Bound checkout missing from history')
  const payload = JSON.stringify({
    id: 'evt_local_' + randomUUID(), type: 'checkout.session.completed', livemode: false,
    data: { object: { id: checkout, mode: 'payment', payment_status: 'paid',
      currency: 'usd', amount_total: 999, metadata: { app: 'ai-stickies', order_id: order } } },
  })
  const signature = await Stripe.webhooks.generateTestHeaderStringAsync({
    payload, secret: process.env.STRIPE_WEBHOOK_SECRET,
  })
  for (let i = 0; i < 2; i++) {
    const response = await api('/api/stripe/webhook', {
      method: 'POST', body: payload, headers: { 'stripe-signature': signature },
    })
    if (!response.ok) throw new Error('Paid order webhook failed: ' + response.status)
  }
  const jobs = await admin.from('generation_jobs').select('id', { count: 'exact', head: true })
    .eq('generation_id', generationId).eq('preview_id', selected.id).throwOnError()
  if (jobs.count !== 1) throw new Error('Expected one generation job after webhook replay')
  let results
  const deadline = Date.now() + 280000
  do {
    await new Promise((r) => setTimeout(r, 3000))
    results = await json(`/api/generations/${generationId}/results`)
  } while (
    ['processing', 'pending'].includes(results.status) &&
    Date.now() < deadline
  )
  if (
    results.status !== 'completed' ||
    results.packs[0]?.stickers.length !== 10 ||
    !results.orders.some((o: { orderId: string; jobStatus: string }) =>
      o.orderId === order && o.jobStatus === 'done')
  )
    throw new Error(
      `Incomplete pack: ${JSON.stringify(results.errors)} ${results.status}`
    )
  const pack = results.packs[0]
  const edited = await api(
    `/api/packs/${pack.id}/stickers/${pack.stickers[0].id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caption: '応援', language: 'ja' }),
    }
  )
  if (!edited.ok) throw new Error('Caption edit failed: ' + edited.status)
  pack.stickers[0].imageUrl = (await edited.json()).imageUrl
  const line = await api(`/api/packs/${pack.id}/export`, {
    method: 'POST',
    headers: { Accept: 'application/zip' },
    body: JSON.stringify({
      stickerIds: pack.stickers.slice(2).map((s: { id: string }) => s.id),
    }),
  })
  if (!line.ok) throw new Error('LINE export failed: ' + (await line.text()))
  {
    await verifyImageArchive(line, 'line')
    await verifyImageArchive(
      await api(`/api/packs/${pack.id}/export/whatsapp`),
      'whatsapp'
    )
  }
  const published = await json(`/api/packs/${pack.id}/share`, {})
  const publicPath = `${base}/api/public/packs/${published.slug}/download`
  const publicImage = `${base}/api/public/packs/${published.slug}/stickers/${pack.stickers[0].id}`
  const visible = await fetch(publicImage)
  if (!visible.ok || !visible.headers.get('cache-control')?.includes('no-store') ||
      !(await sharp(Buffer.from(await visible.arrayBuffer())).metadata()).hasAlpha)
    throw new Error('Public sticker was unavailable, cacheable or missing transparency')
  const album = await fetch(`${base}/packs/${published.slug}`)
  const publicHtml = await album.text()
  if (!album.ok || !publicHtml.includes(new URL(publicImage).pathname) || publicHtml.includes('storage/v1/object/sign'))
    throw new Error('Gallery leaked a signed URL or failed to show the pack')
  if (!(await fetch(publicPath)).ok)
    throw new Error('Public pack download failed')
  if (
    !(await api(`/api/packs/${pack.id}/share`, { method: 'DELETE' })).ok ||
    (await fetch(publicPath)).status !== 404 ||
    (await fetch(publicImage)).status !== 404
  )
    throw new Error('Could not revoke public pack')
  for (const sticker of pack.stickers) {
    const r = await fetch(sticker.imageUrl)
    if (!r.ok) throw new Error('Image not accessible')
    const buffer = Buffer.from(await r.arrayBuffer())
    const metadata = await sharp(buffer).metadata()
    const stats = await sharp(buffer).stats()
    if (
      metadata.format !== 'png' ||
      metadata.width! > 370 ||
      metadata.height! > 320 ||
      buffer.length > 300 * 1024 ||
      stats.isOpaque
    )
      throw new Error(
        'Sticker violates format, size, or transparency requirements'
      )
  }
  const downloaded = await api(`/api/packs/${pack.id}/download`)
  if (!downloaded.ok) throw new Error('Download failed')
  const zip = Buffer.from(await downloaded.arrayBuffer())
  if (zip.toString('ascii', 0, 2) !== 'PK') throw new Error('Invalid ZIP')
  await writeFile('/tmp/ai-stickies-live-pack.zip', zip)
  const denied = await fetch(`${base}/api/packs/${pack.id}/download`)
  if (![401, 403].includes(denied.status))
    throw new Error(`Private download allowed: ${denied.status}`)
  {
    const sticker = pack.stickers[0]
    await json(`/api/packs/${pack.id}/stickers/${sticker.id}`, {
      instruction: 'Make the wave more enthusiastic',
    })
    const until = Date.now() + 60000
    let repaired
    do {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      repaired = await json(`/api/generations/${generationId}/results`)
    } while (repaired.repairPending && Date.now() < until)
    if (
      repaired.packs[0].repairStatus !== 'done' ||
      repaired.packs[0].stickers.length !== 10 ||
      repaired.packs[0].stickers[0].textContent !== '応援'
    )
      throw new Error('One-sticker repair failed')

    const { data: redrawn } = await admin.from('stickers').select('storage_path').eq('id', sticker.id).single().throwOnError()
    const info = await admin.storage.from('stickers').info(redrawn.storage_path)
    if (info.data?.metadata?.language !== 'ja') throw new Error('Redraw lost the Japanese caption language')

    const otherPreview = previews.previews.find((p: { id: string }) => p.id !== selected.id)
    const { data: secondOrder } = await admin.rpc('reserve_sticker_pack_order', {
      p_generation: generationId, p_preview: otherPreview.id, p_user: userId,
    }).throwOnError()
    await admin.rpc('fulfill_sticker_pack_order', {
      p_order: secondOrder, p_checkout: 'cs_test_' + randomUUID(),
    }).throwOnError()
    const claimed = await admin.rpc('claim_sticker_jobs', { p_generation: generationId }).throwOnError()
    if (claimed.data.length !== 1) throw new Error('Expected a single unattended job')
    await admin.from('generation_jobs').update({ lease_until: new Date(0).toISOString() })
      .eq('id', claimed.data[0].id).throwOnError()
    if ((await api('/api/cron/resume-generation')).status !== 401) {
      throw new Error('Unauthenticated scheduler invocation accepted')
    }
    const recovery = await api('/api/cron/resume-generation', {
      headers: { authorization: 'Bearer ' + process.env.CRON_SECRET },
    })
    const recovered = await admin.from('generation_jobs').select('status')
      .eq('id', claimed.data[0].id).single().throwOnError()
    if (!recovery.ok || recovered.data.status !== 'done') {
      throw new Error('Scheduled worker did not finish abandoned paid order')
    }
    await admin
      .from('generation_reservations')
      .update({ created_at: new Date(Date.now() - 25 * 3600000).toISOString() })
      .eq('session_id', sessionId)
      .throwOnError()
    const restored = await json('/api/session')
    if (
      restored.data.generationCount !== 0 ||
      restored.data.remainingGenerations !== 10
    )
      throw new Error('Daily allowance did not reset')

    const { data: rows } = await admin
      .from('stickers')
      .select('storage_path,sequence_number')
      .eq('pack_id', pack.id)
      .throwOnError()
    for (let i = 0; i < 3; i++) {
      const { data: copy } = await admin
        .from('sticker_packs')
        .insert({
          generation_id: generationId,
          style_name: 'Archive fixture ' + i,
          ready: true,
        })
        .select('id')
        .single()
        .throwOnError()
      await admin
        .from('stickers')
        .insert(rows.map((row) => ({ ...row, pack_id: copy.id })))
        .throwOnError()
    }
    const combined = await api(
      '/api/session/download-all?generationId=' + generationId
    )
    const bytes = Buffer.from(await combined.arrayBuffer())
    if (
      !combined.ok ||
      bytes.length <= 4.5 * 1024 * 1024 ||
      bytes.subarray(0, 2).toString() !== 'PK'
    )
      throw new Error('Large combined archive failed')
    console.log('Combined archive downloaded:', bytes.length, 'bytes')
    const orphanPath = randomUUID() + '/unclaimed.png'
    const sample = await readFile('public/stickers/chibi/01.png')
    await admin.storage
      .from('uploads')
      .upload(orphanPath, sample, { contentType: 'image/png' })
      .then((r) => {
        if (r.error) throw r.error
      })
    await admin
      .from('pending_uploads')
      .insert({
        storage_path: orphanPath,
        expires_at: new Date(0).toISOString(),
      })
      .throwOnError()
    const { data: inactive } = await admin
      .from('sessions')
      .insert({ last_active_at: new Date(0).toISOString() })
      .select('id')
      .single()
      .throwOnError()
    await admin.storage
      .from('stickers')
      .upload(inactive.id + '/incomplete.png', sample, {
        contentType: 'image/png',
      })
      .then((r) => {
        if (r.error) throw r.error
      })
    const cleanup = await api('/api/cron/cleanup-sessions', {
      headers: { authorization: 'Bearer ' + process.env.CRON_SECRET },
    })
    if (
      !cleanup.ok ||
      !(await admin.storage.from('uploads').download(orphanPath)).error ||
      !(
        await admin.storage
          .from('stickers')
          .download(inactive.id + '/incomplete.png')
      ).error
    )
      throw new Error('Cleanup left expired storage behind')
    if (!(await api('/api/session')).ok)
      throw new Error('Account unavailable after cleanup')
    await json('/api/auth/logout', {})
    const loggedOut = await json('/api/session')
    if (
      loggedOut.data.signedIn ||
      loggedOut.data.history.length ||
      loggedOut.data.latestUpload
    )
      throw new Error('Logout retained account work')
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
    if (error || !data.properties.email_otp) throw error || new Error('Missing local code')
    const signedIn = await api('/auth/verify', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ email, token: data.properties.email_otp }),
    })
    if (!signedIn.ok || !(await json('/api/session')).data.signedIn)
      throw new Error('Code sign-in did not restore the account')
    console.log('One-sticker redraw, signed webhook replay, sign-out and code sign-in passed')
  }
  console.log(
    'PASS: 5 previews, 10 transparent stickers, ZIP download, private access, one paid order fulfilled once.',
    {
      generationId,
      elapsedSeconds: Math.round((Date.now() - started) / 1000),
      imageCostUsd: 0,
    }
  )
} finally {
  await client.auth.signOut()
  if (sessionId) {
    const uploads = await admin
      .from('uploads')
      .select('storage_path')
      .eq('session_id', sessionId)
    if (uploads.data?.length)
      await admin.storage
        .from('uploads')
        .remove(uploads.data.map((x) => x.storage_path))
  }
  if (generationId) {
    const previews = await admin
      .from('style_previews')
      .select('preview_storage_path')
      .eq('generation_id', generationId)
    const packs = await admin
      .from('sticker_packs')
      .select('id,zip_storage_path,marketplace_zip_path')
      .eq('generation_id', generationId)
    const paths = (previews.data ?? []).map((x) => x.preview_storage_path)
    for (const pack of packs.data ?? []) {
      const stickers = await admin
        .from('stickers')
        .select('storage_path,artwork_path')
        .eq('pack_id', pack.id)
      paths.push(
        ...(stickers.data ?? []).flatMap((x) =>
          [x.storage_path, x.artwork_path].filter(Boolean)
        )
      )
      if (pack.zip_storage_path) paths.push(pack.zip_storage_path)
      if (pack.marketplace_zip_path) paths.push(pack.marketplace_zip_path)
    }
    if (paths.length) await admin.storage.from('stickers').remove(paths)
  }
  if (sessionId) await admin.from('sessions').delete().eq('id', sessionId)
  await admin.auth.admin.deleteUser(userId)
  console.log('Disposable test account and artifacts removed')
}
