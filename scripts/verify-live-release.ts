/** Exercise the release against local Supabase, fixture images and signed Stripe test events. */
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import Stripe from 'stripe'
import { startStripeFixture } from './fixtures/local-stripe'
import { verifyCombinedArchive, verifyImageArchive } from './fixtures/local-exports'
import { verifyImageBudget } from './fixtures/local-budget.mjs'
import { seedLegacyOrder, verifyCheckoutBudget } from './fixtures/local-orders.mjs'
import { verifyLinePickup } from './fixtures/local-line'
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
// The upload finalization trigger requires an actual object in the private bucket.
const budgetPhotos = [randomUUID() + '/budget.png', randomUUID() + '/budget.png']
const bucket = admin.storage.from('uploads')
try {
  const photo = await readFile('public/stickers/chibi/01.png')
  for (const path of budgetPhotos) {
    const { error } = await bucket.upload(path, photo, { contentType: 'image/png' })
    if (error) throw error
  }
  await verifyImageBudget(budgetPhotos)
} finally {
  const { error } = await bucket.remove(budgetPhotos)
  if (error) throw error
}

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
let reusedGeneration: string | undefined
const personalGeneration = randomUUID()
const deluxeGeneration = randomUUID()
const stripe = await startStripeFixture()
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
async function stripeEvent(type: string, object: object) {
  const payload = JSON.stringify({
    id: 'evt_local_' + randomUUID(), type, livemode: false, data: { object },
  })
  const signature = await Stripe.webhooks.generateTestHeaderStringAsync({
    payload, secret: process.env.STRIPE_WEBHOOK_SECRET!,
  })
  const response = await api('/api/stripe/webhook', {
    method: 'POST', body: payload, headers: { 'stripe-signature': signature },
  })
  if (!response.ok) throw new Error(type + ' webhook failed: ' + response.status)
}

async function waitForPurchase(id: string, product: 'personal' | 'deluxe', count: number, redraws: number) {
  const end = Date.now() + 280000
  let completed
  do {
    completed = await json(`/api/generations/${id}/results`)
    if (completed.status !== 'processing') break
    await new Promise(resolve => setTimeout(resolve, 2000))
  } while (Date.now() < end)
  const [pack] = completed.packs
  const [order] = completed.orders
  if (completed.packs.length !== 1 || !pack.ready || pack.product !== product || pack.stickers.length !== count ||
      pack.redrawsRemaining !== redraws || order?.purchaseStatus !== 'paid' || order.redraws !== redraws) {
    throw new Error('Incomplete ' + product + ' pack')
  }
  await verifyImageArchive(await api(`/api/packs/${pack.id}/export/line`), 'line', count)
  return pack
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
  if (previews.previews.length !== 1)
    throw new Error(`Expected one preview, got ${previews.previews.length}`)
  console.log(
    'Preview passed in',
    Math.round((Date.now() - started) / 1000),
    'seconds'
  )
  const selected = previews.previews[0]
  const anonymousReuse = await api('/api/generate/previews', {
    method: 'POST', body: JSON.stringify({ sourcePreviewId: selected.id, language: 'ja' }),
  })
  if (anonymousReuse.status !== 401) throw new Error('Anonymous portrait reuse allowed')
  const { data: previewJob } = await admin.from('generation_jobs').select('id')
    .eq('generation_id', generationId).is('preview_id', null).single().throwOnError()
  const { data: spend } = await admin.from('image_spend').select('slot,paid,settled_at,reserved_usd')
    .eq('job_id', previewJob.id).single().throwOnError()
  if (spend.slot !== 'high' || spend.paid || !spend.settled_at || spend.reserved_usd !== 0.02)
    throw new Error('Expected exactly one metered Runway preview')
  {
    const { data: destination } = await admin
      .rpc('ensure_account_session', { p_user: userId, p_limit: 10 })
      .throwOnError()
    const next =
      '/create/styles?generationId=' + generationId + '&selected=' + selected.id + '&product=animated&locale=ja'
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
    const library = await json('/api/characters')
    if (!library.characters?.some((entry: { id: string }) => entry.id === selected.id))
      throw new Error('The signed-in library lost the guest portrait')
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
  const order = await seedLegacyOrder(userId, generationId, selected.id)
  const { data: resumed } = await admin.rpc('reserve_sticker_pack_order', {
    p_generation: generationId, p_preview: selected.id, p_user: userId,
    p_product: null, p_currency: null, p_amount: null,
  }).throwOnError()
  if (resumed !== order) throw new Error('Could not recover a pending legacy order')
  const pending = await json(`/api/generations/${generationId}/results`)
  if (!pending.orders.some((o: { orderId: string; purchaseStatus: string }) =>
    o.orderId === order && o.purchaseStatus === 'unpaid')) {
    throw new Error('Unbound reservation was considered a payment')
  }
  const resumedCheckout = await json('/api/stripe/checkout', { generationId, previewId: selected.id, resume: true })
  const checkout = stripe.checkout(resumedCheckout.url, 'legacy', 'usd', 999).id
  const forged = await admin.rpc('fulfill_sticker_pack_order', {
    p_order: order, p_checkout: checkout, p_product: 'deluxe', p_amount: 999, p_currency: 'usd',
  })
  if (forged.error?.message !== 'PRICE_MISMATCH') throw new Error('Legacy payment could unlock Deluxe')
  const checkoutHistory = await json('/api/session?images=1')
  if (!checkoutHistory.data.history.some((row: { generationId: string; stage: string }) =>
    row.generationId === generationId && row.stage === 'checkout')) throw new Error('Bound checkout missing from history')
  const legacyPayment = stripe.pay(checkout)
  await stripeEvent('checkout.session.completed', legacyPayment)
  await stripeEvent('checkout.session.completed', legacyPayment)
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

    const afterRedraw = await json('/api/session')
    if (afterRedraw.data.maxGenerations !== 1 || afterRedraw.data.remainingGenerations !== 0 ||
        afterRedraw.data.generationCount !== 1) throw new Error('Wrong free allowance after sign-in and redraw')
    // A historical second signed-in session must see the same merged allowance.
    const { data: sibling } = await admin.from('sessions')
      .insert({ user_id: userId, max_generations: 10 }).select('id').single().throwOnError()
    try {
      const { data: usage } = await admin.from('session_usage').select('generation_count,max_generations,quota_resets_at')
        .eq('id', sibling.id).single().throwOnError()
      if (usage.max_generations !== 1 || usage.generation_count !== 1 || !usage.quota_resets_at)
        throw new Error('Account preview quota was scoped to one browser')
    } finally {
      await admin.from('sessions').delete().eq('id', sibling.id).throwOnError()
    }
    const extra = await admin.rpc('start_sticker_repair', {
      p_pack: pack.id, p_sticker: sticker.id, p_user: userId, p_instruction: 'Another redraw',
    })
    if (extra.error?.message !== 'REPAIR_USED') throw new Error('Legacy redraw limit was not enforced')
    const fork = {
      generationId: randomUUID(), sourcePreviewId: selected.id, language: 'ja',
      personalContext: '[theme:family]', captions: ['おはよう'],
    }
    const unauthorized = await admin.rpc('reuse_sticker_preview', {
      p_generation: fork.generationId, p_source: selected.id, p_user: randomUUID(),
      p_language: 'ja', p_context: fork.personalContext, p_captions: fork.captions,
    })
    if (unauthorized.error?.message !== 'ACCESS_DENIED') throw new Error('Foreign portrait reuse allowed')
    const reused = await json('/api/generate/previews', fork)
    reusedGeneration = reused.generationId
    const replayedFork = await json('/api/generate/previews', fork)
    const { count } = await admin.from('generation_jobs').select('id', { count: 'exact', head: true })
      .eq('generation_id', fork.generationId).throwOnError()
    if (replayedFork.generationId !== reusedGeneration || count !== 0)
      throw new Error('Reusing a portrait scheduled paid image work')
    const { previews: [otherPreview] } = await json(`/api/generations/${reusedGeneration}`)
    const terms = { p_product: 'animated', p_currency: 'jpy', p_amount: 900 }
    const reservation = { p_generation: reusedGeneration, p_preview: otherPreview.id, p_user: userId }
    const choice = { generationId: reusedGeneration, previewId: otherPreview.id }
    await verifyCheckoutBudget(otherPreview.id)
    const first = await json('/api/stripe/checkout', { ...choice, product: 'personal', locale: 'en' })
    const original = stripe.checkout(first.url, 'personal', 'usd', 399)
    const resume = await json('/api/stripe/checkout', { ...choice, resume: true })
    if (resume.url !== first.url) throw new Error('Open Stripe session was replaced')
    original.status = 'expired'
    const replacement = await json('/api/stripe/checkout', { ...choice, product: 'animated', locale: 'ja' })
    const second = stripe.checkout(replacement.url, 'animated', 'jpy', 900)
    if (second.id === original.id || second.metadata.order_id !== original.metadata.order_id)
      throw new Error('Expired checkout did not rotate on the same order')
    const binding = { p_order: second.metadata.order_id, p_checkout: second.id }
    // Simulate the interval between a committed payment and worker dispatch.
    const animatedPayment = stripe.pay(second.id)
    await admin.rpc('fulfill_sticker_pack_order', { ...binding, ...terms }).throwOnError()
    const reprice = await admin.rpc('reserve_sticker_pack_order', {
      ...reservation, p_expired_checkout: binding.p_checkout, p_product: 'deluxe', p_currency: 'usd', p_amount: 999,
    })
    if (reprice.error?.message !== 'ALREADY_PAID') throw new Error('Paid pack could be repriced')
    const claimed = await admin.rpc('claim_sticker_jobs', { p_generation: reusedGeneration }).throwOnError()
    if (claimed.data.length !== 1 || claimed.data[0].sticker_count !== 8 || claimed.data[0].redraws !== 2) throw new Error('Expected a single unattended job')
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
    if (claimed.data[0].image_provider !== 'runway') throw new Error('Checkout provider was not pinned')
    const animated = await admin.from('stickers').select('id').eq('pack_id', claimed.data[0].id).throwOnError()
    if (animated.data.length !== 8) throw new Error('Incorrect Animated pack size')
    await verifyImageArchive(await api(`/api/packs/${claimed.data[0].id}/export/line`), 'line')
    const redraw = {
      p_pack: claimed.data[0].id, p_sticker: animated.data[0].id, p_user: userId, p_instruction: 'Wave',
    }
    await admin.rpc('start_sticker_repair', redraw).throwOnError()
    const { data: [unsubmitted] } = await admin.rpc('claim_sticker_jobs', { p_generation: reusedGeneration }).throwOnError()
    await admin.rpc('finish_sticker_repair', {
      p_job: unsubmitted.id, p_token: unsubmitted.lease_token, p_success: false,
    }).throwOnError()
    for (let i = 0; i < 2; i++) {
      await admin.rpc('start_sticker_repair', redraw).throwOnError()
      const { data: [job] } = await admin.rpc('claim_sticker_jobs', { p_generation: reusedGeneration }).throwOnError()
      if (job.image_provider !== 'runway') throw new Error('Redraw lost its original provider')
      // The second attempt crossed the provider boundary without returning a task ID.
      if (i === 1) await admin.from('image_submissions').insert({ job_id: job.id, slot: 'repair', attempt: 1 }).throwOnError()
      await admin.rpc('finish_sticker_repair', { p_job: job.id, p_token: job.lease_token, p_success: i === 0 }).throwOnError()
    }
    const third = await admin.rpc('start_sticker_repair', redraw)
    if (third.error?.message !== 'REPAIR_USED') throw new Error('Animated redraw limit was not enforced')
    await stripeEvent('charge.refunded', stripe.refund(second.id))
    const refund = await admin.from('sticker_pack_orders').select('refunded_at').eq('id', binding.p_order).single().throwOnError()
    if (!refund.data.refunded_at) throw new Error('Signed refund did not revoke the order')
    await stripeEvent('checkout.session.completed', animatedPayment)
    const replay = await admin.rpc('fulfill_sticker_pack_order', { ...binding, ...terms }).throwOnError()
    const retry = await admin.rpc('retry_sticker_pack_order', reservation)
    const revoked = await json(`/api/generations/${reusedGeneration}/results`)
    if (replay.data !== null || retry.error?.message !== 'PAYMENT_REQUIRED' ||
        revoked.orders[0]?.purchaseStatus !== 'refunded' || revoked.packs.length ||
        (await api(`/api/packs/${claimed.data[0].id}/download`)).ok) {
      throw new Error('Refunded order retained access or could be fulfilled again')
    }
    await json('/api/generate/previews', { ...fork, generationId: deluxeGeneration })
    const { previews: [deluxePreview] } = await json(`/api/generations/${deluxeGeneration}`)
    const sale = await json('/api/stripe/checkout', {
      generationId: deluxeGeneration, previewId: deluxePreview.id, product: 'deluxe', locale: 'zh-TW',
    })
    const deluxe = stripe.checkout(sale.url, 'deluxe', 'twd', 24900)
    const payment = stripe.pay(deluxe.id)
    await stripeEvent('checkout.session.completed', payment)
    const paid = await admin.from('sticker_pack_orders').select('paid_at').eq('id', deluxe.metadata.order_id).single().throwOnError()
    if (!paid.data.paid_at) throw new Error('Signed completion did not fulfill Deluxe')
    const deluxePack = await waitForPurchase(deluxeGeneration, 'deluxe', 24, 3)
    await stripeEvent('refund.updated', {
      payment_intent: stripe.refund(deluxe.id).payment_intent, status: 'succeeded',
    })
    if ((await api(`/api/packs/${deluxePack.id}/export/line`)).ok)
      throw new Error('Refunded Deluxe pack still exports')
    // Return to the app before the webhook arrives, then send the delivered art through LINE pickup.
    await json('/api/generate/previews', {
      ...fork, generationId: personalGeneration, language: 'th', captions: ['สวัสดี', 'ขอบคุณ'],
    })
    const { previews: [personalPreview] } = await json(`/api/generations/${personalGeneration}`)
    const personalSale = await json('/api/stripe/checkout', {
      generationId: personalGeneration, previewId: personalPreview.id, product: 'personal', locale: 'th',
    })
    const personal = stripe.checkout(personalSale.url, 'personal', 'usd', 399)
    const receipt = stripe.pay(personal.id)
    const personalPack = await waitForPurchase(personalGeneration, 'personal', 8, 1)
    await stripeEvent('checkout.session.completed', receipt)
    const confirmed = await json(`/api/generations/${personalGeneration}/results`)
    if (confirmed.packs.length !== 1 || confirmed.packs[0].id !== personalPack.id ||
        personalPack.stickers[0].textContent !== 'สวัสดี') throw new Error('Personal pack changed after confirmation')
    const handoffs = await verifyLinePickup(api, base, personalPack.stickers)
    console.log('Personal pack recovered before webhook and eight LINE images matched on light and dark backgrounds')
    await admin
      .from('generation_reservations')
      .update({ created_at: new Date(Date.now() - 25 * 3600000).toISOString() })
      .eq('session_id', sessionId)
      .throwOnError()
    const restored = await json('/api/session')
    if (
      restored.data.generationCount !== 0 ||
      restored.data.remainingGenerations !== 1 || restored.data.maxGenerations !== 1
    )
      throw new Error('Daily allowance did not reset')

    const { data: rows } = await admin
      .from('stickers')
      .select('storage_path,sequence_number')
      .eq('pack_id', pack.id)
      .throwOnError()
    // Caption choice and PNG compression affect how many packs cross the streaming threshold.
    const copies = Math.ceil((4.5 * 1024 * 1024) / zip.length)
    if (copies > 12) throw new Error('Unexpectedly small fixture pack: ' + zip.length)
    for (let i = 0; i < copies; i++) {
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
    await verifyCombinedArchive(combined, copies + 1)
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
    await admin.from('pending_uploads').update({ expires_at: new Date(0).toISOString() })
      .in('storage_path', handoffs).throwOnError()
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
    const { data: pending } = await admin.from('pending_uploads').select('storage_path')
      .in('storage_path', handoffs).throwOnError()
    if (pending.length) throw new Error('LINE transfer objects were not cleaned up')
    for (const path of handoffs) {
      if (!(await admin.storage.from('uploads').download(path)).error) throw new Error('LINE asset is still stored')
    }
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
    'PASS: legacy, Personal, Animated and Deluxe packs, regional checkout, expiry, ZIP downloads and signed refunds.',
    {
      generationId,
      elapsedSeconds: Math.round((Date.now() - started) / 1000),
      imageCostUsd: 0,
    }
  )
} finally {
  stripe.close()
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
      .in('generation_id', reusedGeneration ? [generationId, reusedGeneration, deluxeGeneration, personalGeneration] : [generationId])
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
