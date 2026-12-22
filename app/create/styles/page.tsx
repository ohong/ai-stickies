'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useLocale } from '@/app/components/locale-provider'
import { Icon, Mascot } from '@/app/components/brand'
import { STYLE_ORDER, STYLES } from '@/src/constants/styles'
import { styleLabel } from '@/src/lib/locale'
import { SendSticker } from '@/src/components/results/send-sticker'
import { StylePreviewCard } from '@/src/components/styles/style-preview-card'
import { formatPackPrice, getPackPrice, isPackProduct, packName, type PackProduct } from '@/src/constants/pack-price'
import { LineTerms, PackOptions } from '@/app/components/pack-options'
import type { GeneratedPreview } from '@/src/hooks/use-generation'
import { parseApiResponse } from '@/src/lib/utils/http'
import type { Design } from '@/src/lib/studio/paint'
import { demoDesign, themeById, type ReplyOptions } from '@/src/lib/studio/themes'
import type { PackOrderStatus } from '@/src/types/pack-order'

interface GenerationData {
  generation: ReplyOptions & { id: string; status: string; packStarted?: boolean }
  completedStyleIds?: string[]
  orders?: PackOrderStatus[]
  checkoutAvailable: boolean
  canReuse: boolean
  previews: GeneratedPreview[]
}

const exampleData: GenerationData = {
  generation: { id: 'garden', status: 'completed' },
  checkoutAvailable: false,
  canReuse: false,
  previews: STYLE_ORDER.map(style => ({
    id: style,
    styleName: STYLES[style].name,
    fidelityLevel: style,
    description: STYLES[style].description,
    previewUrl: '/art/previews/' + style + '.png',
  })),
}

function StylesContent() {
  const { t, locale } = useLocale()
  const router = useRouter()
  const searchParams = useSearchParams()
  const generationId = searchParams.get('generationId')
  const example = !generationId && searchParams.get('example') === 'garden'
  const restoredStyle = searchParams.get('selected')
  const initialProduct = searchParams.get('product')
  const [product, setProduct] = useState<PackProduct>(isPackProduct(initialProduct) ? initialProduct : 'personal')
  const canceled = searchParams.get('checkout') === 'canceled'
  const [generationData, setGenerationData] = useState<GenerationData>()
  const [error, setError] = useState<'retry' | 'unavailable' | 'paused' | null>(null)
  const [attempt, refresh] = useState(0)
  const [submitError, setSubmitError] = useState('')
  const [selection, setSelection] = useState<{ generationId: string; previewId: string }>()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [displayed, setDisplayed] = useState<string>()
  const [designs, setDesigns] = useState<Record<string, Design>>({})
  const initialTheme = themeById(searchParams.get('theme') ?? '')?.id ?? ''

  useEffect(() => {
    const resetOnBack = (event: PageTransitionEvent) => {
      if (event.persisted) setIsSubmitting(false)
    }
    window.addEventListener('pageshow', resetOnBack)
    return () => window.removeEventListener('pageshow', resetOnBack)
  }, [])

  useEffect(() => {
    if (!generationId) return

    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const until = Date.now() + 3 * 60_000
    function schedule(delay: number) {
      if (Date.now() < until) timer = setTimeout(fetchGeneration, delay)
      else setError('paused')
    }
    async function fetchGeneration() {
      let shouldRetry = true
      try {
        const response = await fetch(`/api/generations/${encodeURIComponent(generationId!)}`, { signal: controller.signal })
        shouldRetry = response.status === 429 || response.status >= 500
        const data = await parseApiResponse<GenerationData>(response, 'Failed to load previews')
        if (controller.signal.aborted) return
        setError(null)
        setGenerationData(previous => {
          if (previous?.generation.id !== data.generation.id) return data
          // Polls issue fresh signatures. Keep already displayed images stable while later styles arrive.
          const unchanged = previous.previews.filter(old => data.previews.some(item => item.id === old.id))
          const added = data.previews.filter(item => !unchanged.some(old => old.id === item.id))
          return { ...data, previews: [...unchanged, ...added] }
        })
        if (['pending', 'processing'].includes(data.generation.status)) {
          schedule(2500)
        }
      } catch {
        if (controller.signal.aborted) return
        setError(shouldRetry ? 'retry' : 'unavailable')
        if (shouldRetry) schedule(5000)
        else setGenerationData(undefined)
      }
    }

    void fetchGeneration()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [generationId, attempt])

  const data = example ? exampleData : generationData?.generation.id === generationId ? generationData : undefined
  const selectionId = selection?.generationId === data?.generation.id ? selection?.previewId : restoredStyle
  const selected = data?.previews.find(preview => preview.id === selectionId)
    ?? (!data?.checkoutAvailable || data.previews.length === 1 ? data?.previews[0] : undefined)
  const order = data?.orders?.find(order => order.previewId === selected?.id)
  const purchase = order?.purchaseStatus
  const selectedPaid = selected && purchase !== 'refunded' && (purchase === 'paid' || data?.completedStyleIds?.includes(selected.id))
  const resume = order && (purchase === 'open' || (purchase === 'unpaid' && (!order.isBound || order.product === 'legacy')))
  const offer = getPackPrice(product, locale)
  const checkPayment = purchase === 'pending' || purchase === 'unknown'
  const waiting = !!data && !data.generation.packStarted && data.previews.length < STYLE_ORDER.length &&
    ['pending', 'processing'].includes(data.generation.status)
  const isLoading = !!generationId && error !== 'unavailable' && !data?.previews.length && (!data || waiting)
  const missing = !example && !generationId
  const reconnecting = error === 'retry'
  const paused = error === 'paused'
  const single = data?.previews.length === 1 && !waiting

  function checkAgain() {
    setError(null)
    refresh(value => value + 1)
  }

  const progress = (
    <div role="status">
      {error ? <p>{reconnecting
        ? t('Reconnecting…', '正在重新連線…', '再接続中…')
        : t('Still waiting for your stickers?', '還在等貼圖嗎？', 'スタンプをお待ちですか？')}</p>
        : <p>{t('Drawing in progress…', '正在繪製中…', '作成中…', 'กำลังวาด…')}</p>}
      {(reconnecting || paused) && <button type="button" className="text-link" onClick={checkAgain}>
        {t('Check again', '再次查看', 'もう一度確認')}
      </button>}
    </div>
  )

  async function checkout() {
    if (!generationId || !selected || !data || isSubmitting) return
    const query = new URLSearchParams({ generationId, selected: selected.id })
    const results = `/create/results?${query}`
    if (selectedPaid || checkPayment) {
      router.push(results)
      return
    }
    if (!data.checkoutAvailable || example || purchase === 'refunded') return
    if (!resume) query.set('product', product)
    query.set('locale', locale)

    setSubmitError('')
    setIsSubmitting(true)
    try {
      const response = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          generationId, previewId: selected.id,
          ...(resume ? { resume: true } : { product, locale }),
        }),
      })
      const payload = await response.json().catch(() => null) as {
        url?: string
        error?: string
        code?: string
      } | null
      if (response.status === 401) {
        setIsSubmitting(false)
        router.push('/login?next=' + encodeURIComponent(`/create/styles?${query}`))
        return
      }
      if (response.status === 409 && ['ALREADY_PURCHASED', 'PAYMENT_PENDING'].includes(payload?.code ?? '')) {
        setIsSubmitting(false)
        query.set('checkout', 'success')
        router.push(`/create/results?${query}`)
        return
      }
      if (payload?.code === 'PRODUCT_LOCKED') {
        checkAgain()
        setSubmitError(payload.code)
        setIsSubmitting(false)
        return
      }
      if (!response.ok || !payload?.url) throw new Error(payload?.code || 'CHECKOUT_FAILED')
      window.location.assign(payload.url)
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : 'Could not open checkout.')
      setIsSubmitting(false)
    }
  }


  return (
    <main id="main-content" className="studio styles">
      {isLoading ? (
        <div className="waiting">
          <Mascot pose="draw" size={154} className="painting" />
          <h1>{t('Drawing your stickers…', '正在畫你的貼圖…', 'スタンプを描いています…')}</h1>

          {progress}
          <Link className="text-link mt-4" href="/history">{t('Come back later in My stickers', '稍後到「我的貼圖」查看', 'あとでマイスタンプで見る')}</Link>
        </div>
      ) : !data?.previews.length ? (
        <>
          <Mascot pose="photo" />
          <h1>{missing
            ? t('Start with a photo', '先選一張照片', 'まず写真を選ぼう')
            : t('We couldn’t load your stickers', '無法載入貼圖', 'スタンプを読み込めませんでした')}</h1>
          {!missing && <>
            <p className="lead">{t('Check My stickers on the device you used to make them.', '請用原本的裝置打開「我的貼圖」。', '作成した端末でマイスタンプをご確認ください。')}</p>
            <div className="flex flex-wrap justify-center gap-6 mb-4">
              <Link className="text-link" href="/history">{t('My stickers', '我的貼圖', 'マイスタンプ')}</Link>
              <button className="text-link" onClick={checkAgain}>{t('Check again', '再次查看', 'もう一度確認')}</button>
            </div>
          </>}
          <button className="action" onClick={() => router.push('/create')}>{t('Choose a photo', '選擇照片', '写真を選ぶ')}</button>
        </>
      ) : (
        <>
          <h1>{example ? t('Try a sample sticker', '試試範例貼圖', 'サンプルを試そう') : single
            ? t('Your character is ready', '你的角色畫好了', 'キャラクターができました', 'ตัวละครของคุณพร้อมแล้ว')
            : t('Choose your sticker', '選一張喜歡的貼圖', 'スタンプを選ぼう')}</h1>
          <p className="lead">
            {single
              ? t('Add a message or make eight free replies with this portrait.', '幫角色加上文字，或免費做成八張日常回覆。', '言葉を添えたり、この似顔絵で8つの返事を無料で作れます。', 'ใส่ข้อความหรือทำ 8 ข้อความฟรีจากภาพนี้')
              : t('Tap a sticker to see it up close and share it.', '點一下貼圖，就能放大看、加字或分享。', 'タップすると大きく表示され、文字を入れたり共有したりできます。')}
          </p>
          {canceled && <p role="status">{t('Checkout canceled. Your style is still selected.', '已取消結帳，保留了原先選的畫風。', 'お支払いをキャンセルしました。絵柄は選択したままです。')}</p>}
          {(waiting || reconnecting || paused) && progress}
          {single && data.checkoutAvailable && <a href="#packs" className="text-link mb-4">{t('See illustrated packs', '查看專屬貼圖組', 'セットを見る', 'ดูชุดภาพวาด')}</a>}
          {!single && <fieldset className="style-options" disabled={isSubmitting}>
            <legend className="sr-only">{t('Sticker style', '貼圖畫風', '絵柄')}</legend>
            {data.previews.map(preview => (
              <StylePreviewCard key={preview.id} previewUrl={preview.previewUrl} styleName={styleLabel(t, preview.styleName)}
                isSelected={selected?.id === preview.id} onSelect={() => {
                  setSelection({ generationId: data.generation.id, previewId: preview.id })
                  setSubmitError('')
                }} />
            ))}
          </fieldset>}
          {selected && <>
            {!single && <p className="selected-style font-bold mb-1" aria-live="polite">{styleLabel(t, selected.styleName)}</p>}
            <SendSticker url={selected.previewUrl} name={styleLabel(t, selected.styleName)} disabled={isSubmitting}
              preview={{
                initialReplies: data.generation,
                design: designs[selected.id] ?? demoDesign(t,searchParams.get('reply'),initialTheme),
                onReady: () => setDisplayed(selected.previewUrl),
                initialSet: example && !selection && searchParams.get('set')==='1',
                change: value => setDesigns(old => ({ ...old, [selected.id]: value })),
              }}
              onRefresh={example ? undefined : () => { setGenerationData(undefined); checkAgain() }} />
          </>}
          {example ? (
            <Link href="/create?new=1" className="text-link mt-5"><Icon name="photo" />{t('Use my own photo', '換我的照片', '自分の写真で作る')}</Link>
          ) : waiting && !selectedPaid ? (
            <Link className="text-link mt-4" href="/history">{t('Come back later in My stickers', '稍後到「我的貼圖」查看', 'あとでマイスタンプで見る')}</Link>
          ) : (
            <>
              <div className="pack-offer" id="packs">
                {submitError && <p role="alert" className="notice">{submitError === 'DAILY_BUDGET'
                  ? t('Today’s drawing slots are full. No payment was taken. Please try again after midnight UTC.', '今日製作名額已滿，尚未扣款。請於台灣時間早上 8 點後再試。', '本日の作成枠がいっぱいです。料金はかかりません。日本時間の午前9時以降にお試しください。', 'วันนี้คิววาดเต็มแล้ว ยังไม่มีการเรียกเก็บเงิน ลองอีกครั้งหลัง 7 โมงเช้าตามเวลาไทย')
                  : submitError === 'PRODUCT_LOCKED'
                  ? t('There is already an open checkout. Resume it below.', '已有未完成的結帳，請在下方繼續。', 'お支払いの途中です。下から再開してください。', 'มีรายการที่ยังชำระไม่เสร็จ ดำเนินการต่อด้านล่าง')
                  : t('Couldn’t open checkout. Please try again.', '無法開啟結帳頁面，請再試一次。', 'お支払い画面を開けませんでした。もう一度お試しください。')}</p>}
                {purchase === 'refunded' ? (
                  <p role="status">{t('This order was refunded. Your free portrait is still yours.', '此訂單已退款。免費角色仍可使用。', 'この注文は返金済みです。無料の似顔絵は引き続きお使いいただけます。', 'คืนเงินคำสั่งซื้อนี้แล้ว ภาพวาดฟรีของคุณยังใช้ได้')}</p>
                ) : checkPayment || selectedPaid ? (
                  <button type="button" className="quiet-action" onClick={checkout}>
                    {selectedPaid ? t('View your pack', '查看貼圖組', 'セットを見る') : t('Check payment status', '查看付款狀態', '決済状況を確認')}
                  </button>
                ) : data.checkoutAvailable ? (
                  <>
                    {resume ? (
                      <p className="font-bold">{isPackProduct(order.product) ? packName(t, order.product) : 'AI Stickies'} · {t(`${order.stickerCount} stickers`, `${order.stickerCount} 張貼圖`, `${order.stickerCount}枚セット`, `สติกเกอร์ ${order.stickerCount} รูป`)}</p>
                    ) : (
                      <fieldset disabled={isSubmitting}>
                        <legend className="mb-3 w-full text-2xl font-extrabold text-foreground">{t('A new drawing for every reply', '每句回覆都有不同動作', '返事ごとに違うポーズで', 'วาดท่าใหม่ให้ทุกข้อความ')}</legend>
                        <p className="mb-4">{t('Choose a pack. Pay once, no subscription.', '選一組貼圖，單次付費，無須訂閱。', 'セットを選んでください。買い切りで月額料金はありません。', 'เลือกชุด จ่ายครั้งเดียว ไม่มีค่าสมาชิก')}</p>
                        <PackOptions locale={locale} selection={{ product, choose: id => { setProduct(id); setSubmitError('') } }} />
                      </fieldset>
                    )}
                    <LineTerms locale={locale} animated={(resume ? order.product : product) === 'animated'} />
                    <button type="button" className="action action-large" onClick={checkout} disabled={!selected || isSubmitting || displayed !== selected.previewUrl}>
                      {isSubmitting ? t('Opening checkout…', '前往結帳…', 'お支払い画面へ…') : resume
                        ? t('Resume checkout', '繼續結帳', 'お支払いを再開', 'ชำระเงินต่อ') + ' · ' + formatPackPrice(order.amount, order.currency)
                        : t(`Buy ${offer.stickerCount} stickers`, `購買 ${offer.stickerCount} 張貼圖`, `${offer.stickerCount}枚セットを購入`, `ซื้อสติกเกอร์ ${offer.stickerCount} รูป`) + ' · ' + offer.formatted}
                    </button>
                  </>
                ) : <p>{t('Pack purchases are temporarily unavailable. All previews are free to save.', '貼圖組暫停販售，所有預覽圖都能免費儲存。', 'セットの販売は一時停止中です。すべてのプレビューを無料で保存できます。')}</p>}
              </div>
              {selected && data.canReuse && <div><Link href={'/characters?selected=' + encodeURIComponent(selected.id)} className="text-link mt-5">
                {t('Reuse this character', '再用這個角色', 'このキャラクターを使う', 'ใช้ตัวละครนี้อีกครั้ง')}
              </Link></div>}
              <Link href="/create?new=1" className="text-link mt-4"><Icon name="photo" />{t('Try a different photo', '再換一張照片', '別の写真で作る')}</Link>
            </>
          )}
        </>
      )}
    </main>
  )
}

function StylesForGeneration() {
  const params = useSearchParams()
  return <StylesContent key={params.get('generationId') ?? params.get('example')} />
}

export default function StylesPage() {
  return <Suspense><StylesForGeneration /></Suspense>
}
