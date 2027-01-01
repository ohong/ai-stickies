'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Icon, Mascot } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'
import { emailSignInMode } from '@/src/lib/config'
import { styleLabel } from '@/src/lib/locale'
import { Progress } from '@/components/ui/progress'
import { useDownload } from '@/src/hooks/use-download'
import { parseApiResponse } from '@/src/lib/utils/http'
import { StickerPackCard, StickerPackCardSkeleton } from '@/src/components/results/sticker-pack-card'
import { isPackProduct, type OrderProduct } from '@/src/constants/pack-price'
import { AnimatedPack } from '@/src/components/results/animated-pack'
import { PaidLineSheet } from '@/src/components/studio/line-sheet'
import { PaidGiftButton } from '@/src/components/studio/gift'
import { StickerModal } from '@/src/components/results/sticker-modal'
import { ArchiveFallback, DownloadAllButton } from '@/src/components/results/download-buttons'
import { MarketplaceExportModal } from '@/src/components/results/marketplace-export-modal'
import { PlatformExportModal } from '@/src/components/results/platform-export-modal'
import { Confetti } from '@/src/components/results/confetti'
import { ShareButtons } from '@/app/components/results/share-buttons'
import type { Platform } from '@/src/constants/platform-specs'
import type { PackOrderStatus } from '@/src/types/pack-order'

interface StickerData {
  id: string
  sequenceNumber: number
  imageUrl: string
  emotion: string | null
  editable?: boolean
  hasText: boolean
  textContent: string | null
}

interface PackData {
  id: string
  styleName: string
  stickersCompleted: number
  stickers: StickerData[]
  product: OrderProduct
  previewId: string | null
  stickerCount: number
  redrawsRemaining: number
  repairStatus?: string | null
  ready: boolean
  shareSlug: string | null
  zipUrl: string | null
}

interface ResultsData {
  status: 'pending' | 'processing' | 'completed' | 'failed'
  packs: PackData[]
  orders?: PackOrderStatus[]
  expectedPacks?: number
  expectedStickers?: number
  budgetResumeAt?: string | null
  repairPending?: boolean
  errors: string[]
  totalStickersPerPack: number
}

function ResultsContent() {
  const { t, locale } = useLocale()
  const searchParams = useSearchParams()
  const generationId = searchParams.get('generationId')
  const selectedPreview = searchParams.get('selected')

  const [revision, refreshResults] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<'retry' | 'load' | 'previews' | 'auth' | null>(null)
  const [resultsData, setResultsData] = useState<ResultsData | null>(null)
  const [retryError, setRetryError] = useState('')
  const [retrying, setRetrying] = useState(false)

  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null)
  const [isStickerModalOpen, setIsStickerModalOpen] = useState(false)
  const [isMarketplaceModalOpen, setIsMarketplaceModalOpen] = useState(false)
  const [isPlatformModalOpen, setIsPlatformModalOpen] = useState(false)
  const [exportingPlatform, setExportingPlatform] = useState<Platform | null>(null)

  const [linePackId, setLinePackId] = useState<string>()

  const {
    isDownloading,
    archive,
    downloadError,
    currentDownload,
    downloadPack,
    downloadAll,
    downloadMarketplaceZip,
    downloadPlatformExport,
    clearError,
  } = useDownload()

  useEffect(() => {
    if (!generationId) return

    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const paymentPollUntil = Date.now() + 60_000
    const signedImages = new Map<string, string>()

    async function fetchResults() {
      let shouldRetry = true
      try {
        const response = await fetch(`/api/generations/${encodeURIComponent(generationId!)}/results`, { signal: controller.signal })
        shouldRetry = response.status === 429 || response.status >= 500
        if (response.status === 401 || response.status === 403) {
          if (controller.signal.aborted) return
          setResultsData(null)
          setError('auth')
          return
        }
        if (response.status === 404) {
          const payload = await response.json().catch(() => null)
          if (controller.signal.aborted) return
          setResultsData(null)
          setError(payload?.code === 'NO_PACKS' ? 'previews' : 'load')
          return
        }
        const data = await parseApiResponse<ResultsData>(
          response,
          'Failed to load results'
        )
        if (controller.signal.aborted) return
        // A fresh signature for the same file must not restart a slow share download.
        // A manual refresh recreates the map to recover from expired links.
        for (const pack of data.packs) {
          for (const sticker of pack.stickers) {
            const path = sticker.imageUrl.split('?')[0]
            const current = signedImages.get(path)
            if (current) sticker.imageUrl = current
            else signedImages.set(path, sticker.imageUrl)
          }
        }
        setResultsData(data)
        setError(null)

        const confirming = data.orders?.some(order =>
          order.purchaseStatus === 'pending' || order.purchaseStatus === 'unknown')
        const checkingPayment = confirming && Date.now() < paymentPollUntil
        if (checkingPayment || data.repairPending || data.status === 'processing' || data.status === 'pending' ||
          data.orders?.some(order => order.jobStatus === 'queued' || order.jobStatus === 'running')) {
          const wait = !checkingPayment && data.budgetResumeAt ? Date.parse(data.budgetResumeAt) - Date.now() : 0
          timer = setTimeout(fetchResults, wait > 0 ? Math.min(300_000, Math.max(10_000, wait)) : 2500)
        }
      } catch {
        if (controller.signal.aborted) return
        if (!shouldRetry) setResultsData(null)
        setError(shouldRetry ? 'retry' : 'load')
        if (shouldRetry) timer = setTimeout(fetchResults, 5000)
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    fetchResults()

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [generationId, revision])

  async function retryPack(previewId: string) {
    setRetryError('')
    setRetrying(true)
    try {
      const response = await fetch('/api/generate/packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generationId, previewId }),
      })
      await parseApiResponse(response, 'Could not restart your pack')
      refreshResults(value => value + 1)
    } catch {
      setRetryError(previewId)
    } finally {
      setRetrying(false)
    }
  }

  const handleStickerClick = (sticker: StickerData) => {
    setSelectedStickerId(sticker.id)
    setIsStickerModalOpen(true)
  }

  const handleDownloadAll = async () => {
    if (generationId) {
      await downloadAll(generationId)
    }
  }

  const handleMarketplaceExport = async (packId: string, ids: string[]) => {
    if (await downloadMarketplaceZip(packId, ids)) setIsMarketplaceModalOpen(false)
  }

  const handlePlatformExport = async (platform: Platform, packId: string) => {
    const packs = resultsData?.packs
    if (!packs || packs.length === 0) return
    const pack = packs.find(p => p.id === packId)
    if (!pack) return
    if (platform === 'line') {
      clearError()
      setLinePackId(pack.id)
      setIsPlatformModalOpen(false)
      setIsMarketplaceModalOpen(true)
      return
    }
    setExportingPlatform(platform)
    const downloaded = await downloadPlatformExport(pack.id, pack.styleName, platform)
    setExportingPlatform(null)
    if (downloaded) setIsPlatformModalOpen(false)
  }

  const openMarketplace = () => {
    clearError()
    setLinePackId(undefined)
    setIsMarketplaceModalOpen(true)
  }

  const openPlatformExport = () => {
    clearError()
    setIsPlatformModalOpen(true)
  }


  if (isLoading && generationId) {
    return (
      <main id="main-content" className="studio results">
        <h1 className="mb-6">{t('Loading your stickers…', '正在載入貼圖…', 'スタンプを読み込んでいます…')}</h1>
        <StickerPackCardSkeleton />
      </main>
    )
  }

  if (generationId && error === 'auth') {
    if (emailSignInMode() === 'off') return (
      <main id="main-content" className="studio">
        <Mascot pose="letter" className="mb-5" />
        <h1>{t('Sign-in is temporarily unavailable', '目前暫時無法登入', '現在ログインできません')}</h1>
        <p className="lead">{t('Try again later or contact support using your payment receipt. Please don’t pay again.', '請稍後再試，或透過付款收據上的聯絡方式詢問客服。請勿重複付款。', 'しばらくしてからもう一度お試しいただくか、領収書の連絡先にお問い合わせください。再度の決済は不要です。')}</p>
        <Link className="action" href="/history">{t('My stickers', '我的貼圖', 'マイスタンプ')}</Link>
      </main>
    )
    const next = `/create/results?${searchParams.toString()}`
    return (
      <main id="main-content" className="studio">
        <Mascot pose="letter" className="mb-5" />
        <h1>{t('Sign in to open your pack', '請登入查看貼圖組', 'ログインしてセットを開く')}</h1>
        <p className="lead">{t('Use the email you used to buy your stickers.', '請使用購買貼圖時的電子郵件信箱。', '購入時のメールアドレスを使ってください。')}</p>
        <Link className="action" href={`/login?next=${encodeURIComponent(next)}`}>{t('Sign in', '登入', 'ログイン')}</Link>
      </main>
    )
  }

  if (generationId && error === 'previews') {
    return (
      <main id="main-content" className="studio">
        <Mascot pose="heart" className="mb-5" />
        <h1>{t('Your previews are ready', '預覽圖做好了', 'プレビューができました')}</h1>
        <Link className="action mt-6" href={`/create/styles?${new URLSearchParams({ generationId })}`}>
          {t('Return to previews', '返回預覽', 'プレビューに戻る')}
        </Link>
      </main>
    )
  }

  if (!resultsData || !generationId) {
    return (
      <main id="main-content" className="studio">
        <Mascot pose="letter" className="mb-4" />
        <h1 role="status">{error === 'retry'
          ? t('Reconnecting…', '正在重新連線…', '再接続中…')
          : t('Results not found', '找不到貼圖', 'スタンプが見つかりません')}</h1>
        <p className="lead">{t('Open My stickers on the device you used to make them.', '請用原本製作貼圖的裝置打開「我的貼圖」。', '作成した端末で「マイスタンプ」を開いてください。')}</p>
        <Link className="action" href="/history">{t('My stickers', '我的貼圖', 'マイスタンプ')}</Link>
        {generationId && <div><button className="text-link mt-5" onClick={() => refreshResults(value => value + 1)}>{t('Try again', '再試一次', 'もう一度試す')}</button></div>}
      </main>
    )
  }

  const { packs, status, totalStickersPerPack, orders = [] } = resultsData
  const refunded = orders.filter(order => order.purchaseStatus === 'refunded')
  const confirming = orders.some(order => order.purchaseStatus === 'pending')
  const paymentUnknown = orders.some(order => order.purchaseStatus === 'unknown')
  const unfinished = orders.filter(order => order.purchaseStatus === 'open' || order.purchaseStatus === 'unpaid')
  const failedOrders = orders.filter(order => order.purchaseStatus === 'paid' && order.jobStatus === 'failed')
  const readyPacks = packs.filter(p => p.ready)
  const paidOrders = new Map(orders.filter(order => order.purchaseStatus === 'paid')
    .map(order => [order.previewId, order.orderId]))
  const totalStickers = packs.reduce((sum, pack) => sum + pack.stickers.length, 0)
  const expectedStickers = resultsData.expectedStickers ?? Math.max((resultsData.expectedPacks ?? packs.length) * totalStickersPerPack, totalStickersPerPack)
  const progressValue = expectedStickers ? Math.min(100, Math.round((totalStickers / expectedStickers) * 100)) : 0
  const isProcessing = status === 'processing' || status === 'pending' ||
    orders.some(order => order.jobStatus === 'queued' || order.jobStatus === 'running')

  const resumeAt = resultsData.budgetResumeAt && new Date(resultsData.budgetResumeAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const activePack = packs.find(p => p.stickers.some(s => s.id === selectedStickerId))
  const selectedPackStickers = activePack?.stickers ?? []
  const currentStickerIndex = selectedPackStickers.findIndex(s => s.id === selectedStickerId)
  const selectedSticker = selectedPackStickers[currentStickerIndex] ?? null

  const failed = !isProcessing && (status === 'failed' || failedOrders.length > 0)
  const noPack = !readyPacks.length && !isProcessing && !confirming && !paymentUnknown && !failed
  const refundOnly = noPack && refunded.length > 0 && !unfinished.length
  const previews = `/create/styles?${new URLSearchParams({
    generationId, ...(selectedPreview && { selected: selectedPreview }),
  })}`
  const downloadMessage = downloadError
    ? t('Download failed. Check your connection and try again.', '下載失敗。請確認網路連線後再試一次。', 'ダウンロードできません。接続を確認してもう一度お試しください。')
    : null

  let title = readyPacks.length === 1
    ? t('Your sticker pack is ready', '你的貼圖做好了', 'スタンプができました')
    : t('Your sticker packs are ready', '你的貼圖都做好了', 'スタンプができました')
  let description = t(
    `${readyPacks.length} pack${readyPacks.length === 1 ? '' : 's'} with ${totalStickers} stickers. Tap one to save or share it on LINE.`,
    `共 ${readyPacks.length} 組、${totalStickers} 張貼圖。點一張就能儲存或用 LINE 分享。`,
    `全${readyPacks.length}セット、計${totalStickers}枚。タップして保存したり、LINEで送ったりできます。`, `สติกเกอร์ ${readyPacks.length} ชุด รวม ${totalStickers} รูป แตะรูปเพื่อบันทึกหรือแชร์ใน LINE`,
  )
  if (paymentUnknown) {
    title = t('We couldn’t check your payment', '暫時無法查詢付款狀態', '決済状況を確認できません')
    description = t('Check again here or return through My stickers before making another payment.', '請在這裡或「我的貼圖」重新查詢，確認後再付款。', '次の決済の前に、ここかマイスタンプからもう一度ご確認ください。')
  } else if (confirming) {
    title = t('Confirming your payment', '正在確認付款', 'お支払いを確認中です')
    description = t('We’ll start as soon as Stripe confirms payment. No need to pay again.', 'Stripe 確認付款後就會開始製作。請勿重複付款。', 'Stripeで決済を確認したら作り始めます。再度お支払いする必要はありません。')
  } else if (isProcessing) {
    title = resumeAt ? t('Drawing paused', '暫停繪製', '作成を一時停止中', 'หยุดวาดชั่วคราว') : t('Making your stickers', '正在繪製貼圖', 'スタンプを描いています')
    description = t('You can come back anytime through My stickers.', '隨時都能從「我的貼圖」回來查看。', 'いつでも「マイスタンプ」から確認できます。')
  } else if (failed && readyPacks.length) {
    title = t('Some stickers are ready', '部分貼圖已完成', '一部のスタンプが完成しました')
    description = t('Your finished packs are ready to share. See below for the pack that needs attention.', '完成的貼圖組可以分享了。下方會顯示尚未完成的貼圖組。', '完成したセットは共有できます。未完成のセットは下でご確認ください。')
  } else if (failed) {
    title = t('Sticker pack generation failed', '貼圖組製作失敗', 'セットを作成できませんでした')
    description = failedOrders.length
      ? t('Your purchase is saved. You won’t be charged again.', '已保留購買紀錄，不會重複收費。', '購入履歴は保存されています。追加料金はかかりません。')
      : t('We couldn’t finish this pack.', '這組貼圖沒能畫完。', 'このセットは完成しませんでした。')
  } else if (refundOnly) {
    title = t('Payment refunded', '已退款', '返金済み', 'คืนเงินแล้ว')
    description = t('Refunded packs are no longer available. Contact support if you have questions.', '已退款的貼圖組無法再使用。如有疑問，請聯絡客服。', '返金済みのセットは利用できません。ご不明な点はサポートまでご連絡ください。', 'ใช้ชุดที่คืนเงินแล้วไม่ได้ หากมีคำถามโปรดติดต่อฝ่ายช่วยเหลือ')
  } else if (noPack) {
    title = t('Your previews are ready', '預覽圖做好了', 'プレビューができました')
    description = t('There’s no completed pack for this photo yet.', '這張照片還沒有完成的貼圖組。', 'この写真で作成済みのセットはありません。')
  }

  return (
    <main id="main-content" className="studio results">
      {readyPacks.length > 0 && !confirming && !paymentUnknown && !isProcessing && !failed && <Confetti />}
      <div aria-live="polite">
        <Mascot pose={confirming || isProcessing ? 'draw' : failed ? 'letter' : 'heart'} size={94} className="mb-4" />
        <h1>{title}</h1>
        <p className="lead">{description}</p>
      </div>
      {refunded.length > 0 && <div className="results-actions">
        {!refundOnly && <p>{t('Refunded packs are no longer available.', '已退款的貼圖組無法再使用。', '返金済みのセットは利用できません。', 'ใช้ชุดที่คืนเงินแล้วไม่ได้')}</p>}
        <Link className="text-link" href="/support">{t('Get help', '尋求協助', 'サポート', 'ขอความช่วยเหลือ')}</Link>
      </div>}
      {(confirming || paymentUnknown || (noPack && !unfinished.length && !refundOnly)) && <div className="results-actions">
        {(confirming || paymentUnknown) && <button className="quiet-action" onClick={() => refreshResults(value => value + 1)}>
          {t('Check payment status', '查看付款狀態', '決済状況を確認')}
        </button>}
        <Link className="text-link" href={previews}>{t('Return to previews', '返回預覽', 'プレビューに戻る')}</Link>
      </div>}
      {resumeAt && <p role="status" className="notice mb-5">
        {t(`Drawing is paused until ${resumeAt}. We’ll retry automatically. Your purchase is saved.`, `暫停繪製至 ${resumeAt}，屆時會自動重試。已保留購買紀錄。`, `${resumeAt}まで作成を一時停止しています。自動で再試行します。購入履歴は保存されています。`, `หยุดวาดชั่วคราวถึง ${resumeAt} ระบบจะลองใหม่อัตโนมัติ บันทึกการซื้อแล้ว`)}
      </p>}
      {isProcessing && <div className="max-w-md mx-auto mb-6">
        <p role="status" className="tabular-nums mb-2">{t(`${totalStickers} of ${expectedStickers} finished`, `已完成 ${totalStickers} / ${expectedStickers} 張`, `${expectedStickers}枚中${totalStickers}枚完成`, `เสร็จแล้ว ${totalStickers} จาก ${expectedStickers} รูป`)}</p>
        <Progress value={progressValue} aria-label={t('Sticker progress', '貼圖進度', '作成状況')} />
      </div>}
      {error && <p role="status" className="notice">{error === 'retry'
        ? t('Reconnecting to get the latest results.', '正在重新連線，取得最新貼圖。', '最新の結果を取得するため再接続しています。')
        : t('Couldn’t load updates. Refresh the page.', '無法取得最新貼圖，請重新整理頁面。', '更新できません。ページを再読み込みしてください。')}</p>}

      {unfinished.map(order => (
        <div key={order.orderId} className="mb-4 rounded-2xl border bg-card p-5">
          <p>{styleLabel(t, order.styleName)} · {order.purchaseStatus === 'open'
            ? t('Checkout is still open.', '尚未完成結帳。', 'お支払いはまだ完了していません。')
            : t('Payment wasn’t completed.', '這筆付款沒有完成。', '決済は完了しませんでした。')}</p>
          {/* Load the checkout locale through the proxy, even when this browser uses another language. */}
          <a className="text-link" href={`/create/styles?${new URLSearchParams({
            generationId, selected: order.previewId,
            ...(isPackProduct(order.product) && order.checkoutLocale && { product: order.product, locale: order.checkoutLocale }),
          })}`}>
            {t('Review your selection', '查看選擇的畫風', '選んだ絵柄を確認')}
          </a>
        </div>
      ))}
      {failedOrders.map(order => {
        const style = styleLabel(t, order.styleName)
        return (
          <section key={order.orderId} className="mb-4 rounded-2xl border bg-card p-5">
            <h2 className="mb-4 text-xl">{t(`${style} pack needs another try`, `「${style}」貼圖組需要重試`, `「${style}」のセットをもう一度お試しください`, `ลองทำชุด${style}อีกครั้ง`)}</h2>
            {order.canRetry && <button className="action" onClick={() => retryPack(order.previewId)} disabled={retrying}>
              {retrying ? t('Restarting…', '重新製作中…', '再開しています…') : t('Retry purchased pack', '重新製作已購買的貼圖組', '購入したセットを再作成')}
            </button>}
            <p className="mt-4 break-words">
              {order.supportEmail ? <a className="text-link"
                href={`mailto:${order.supportEmail}?subject=${encodeURIComponent(`AI Stickies · ${order.orderId}`)}`}>
                {t('Email support about this pack', '寄信給客服', 'サポートにメールする')}
              </a> : t('Use the contact on your payment receipt for help.', '如需協助，請使用付款收據上的聯絡方式。', 'お支払いの領収書に記載の連絡先までお問い合わせください。')}
              <br />{t('Order', '訂單編號', '注文番号')} {order.orderId}
            </p>
            {retryError === order.previewId && <p role="alert">{t('Couldn’t restart the pack. Check My stickers before retrying.', '無法重新製作，請先查看「我的貼圖」。', '再作成できませんでした。「マイスタンプ」をご確認ください。')}</p>}
          </section>
        )
      })}
      {!failedOrders.length && (failed || resultsData.errors.length > 0) && (
        <Link className="quiet-action mb-5" href={previews}><Icon name="retry" />{t('Try again', '再試一次', 'もう一度試す')}</Link>
      )}
      {downloadMessage && !isPlatformModalOpen && !isMarketplaceModalOpen && <div role="alert" className="notice">
        {downloadMessage} <button onClick={clearError} className="text-link">{t('Dismiss', '關閉', '閉じる')}</button>
      </div>}
      {packs.map(pack => (
        <div key={pack.id} className="mb-6 text-left">
          <StickerPackCard
            styleName={pack.styleName}
            expected={pack.stickerCount}
            stickers={pack.stickers}
            onStickerClick={handleStickerClick}
            onDownload={pack.ready ? () => downloadPack(pack.id, pack.styleName) : undefined}
            isDownloading={isDownloading}
            currentDownload={currentDownload}
          />
          {pack.repairStatus && !(resumeAt && resultsData.repairPending) && <p role="status" className="mt-2">
            {pack.repairStatus === 'done'
              ? t('Sticker redrawn.', '貼圖已重畫。', '描き直しました。')
              : pack.repairStatus === 'failed'
                ? t('Redraw failed. Your original sticker is available.', '重畫失敗，原圖仍可使用。', '描き直せませんでした。元のスタンプをお使いいただけます。')
                : t('Redrawing your sticker…', '正在重畫貼圖…', 'スタンプを描き直しています…')}
          </p>}
          {pack.ready && pack.product === 'animated' && <AnimatedPack stickers={pack.stickers} />}
          {pack.ready && <div className="my-4 flex flex-wrap items-center gap-3">
            <PaidLineSheet stickers={pack.stickers} />
            <PaidGiftButton stickers={pack.stickers} animated={pack.product === 'animated'} />
            {pack.previewId && <Link className="text-link" href={'/characters?selected=' + encodeURIComponent(pack.previewId)}>
              {t('Use this character again', '再次使用這個角色', 'このキャラクターを再利用', 'ใช้ตัวละครนี้อีกครั้ง')}
            </Link>}
            {pack.redrawsRemaining !== undefined && <span className="text-base">
              {t(`Redraws left: ${pack.redrawsRemaining}`, `剩餘重畫次數：${pack.redrawsRemaining}`, `描き直し残り${pack.redrawsRemaining}回`, `วาดใหม่ได้อีก ${pack.redrawsRemaining} ครั้ง`)}
            </span>}
          </div>}
          {pack.ready && <ShareButtons packId={pack.id} shareSlug={pack.shareSlug} packName={pack.styleName}
            onChange={shareSlug => {
              setResultsData(prev => prev && ({
                ...prev, packs: prev.packs.map(row => row.id === pack.id ? { ...row, shareSlug } : row),
              }))
              refreshResults(value => value + 1)
            }} />}
          {pack.ready && pack.previewId && paidOrders.has(pack.previewId) && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 text-base">
              <span className="min-w-0 break-all">{t('Order', '訂單編號', '注文番号', 'หมายเลขคำสั่งซื้อ')}{' '}
                <span className="select-all">{paidOrders.get(pack.previewId)}</span>
              </span>
              <Link href="/support" className="text-link">
                {t('Order help', '訂單協助', '注文のサポート', 'ขอความช่วยเหลือเรื่องคำสั่งซื้อ')}
              </Link>
            </p>
          )}
        </div>
      ))}
      {readyPacks.length > 0 && !isProcessing && (
        <div className="results-actions">
          {readyPacks.length > 1 && <DownloadAllButton onDownload={handleDownloadAll} isDownloading={isDownloading} currentDownload={currentDownload} packCount={readyPacks.length} />}
          <button className="quiet-action" onClick={openPlatformExport} disabled={isDownloading}>
            {t('Export for other apps', '匯出至其他應用程式', '他のアプリ用に書き出す')}
          </button>
          <button className="quiet-action" onClick={openMarketplace} disabled={isDownloading}>
            {t('LINE Marketplace', 'LINE 原創市集', 'LINE Creators Market')}
          </button>
        </div>
      )}
      {archive && <ArchiveFallback archive={archive} />}
      <nav className="results-actions">
        <Link href="/create?new=1" className="text-link"><Icon name="photo" />{t('Create more stickers', '再做一組貼圖', 'もっと作る')}</Link>
        <Link href="/history" className="text-link"><Icon name="album" />{t('View history', '查看紀錄', '履歴を見る')}</Link>
      </nav>

      <StickerModal key={selectedSticker?.id} published={!!activePack?.shareSlug}
        redrawsRemaining={activePack?.redrawsRemaining}
        onRedraw={selectedSticker && activePack?.ready && activePack.redrawsRemaining > 0 && !resultsData.repairPending && !['running', 'queued'].includes(activePack.repairStatus ?? '') ? async instruction => {
          const response = await fetch(`/api/packs/${activePack.id}/stickers/${selectedSticker.id}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ instruction })
          })
          await parseApiResponse(response, 'Could not start redraw')
          setIsStickerModalOpen(false)
          refreshResults(v => v + 1)
        } : undefined}
        onCaption={activePack?.ready && !resultsData.repairPending && selectedSticker ? async caption => {
          const response = await fetch(`/api/packs/${activePack.id}/stickers/${selectedSticker.id}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caption, language: locale })
          })
          const update = await parseApiResponse<Pick<StickerData,'imageUrl' | 'textContent' | 'hasText'>>(response, 'Could not save caption')
          setResultsData(prev => prev && ({
            ...prev,
            packs: prev.packs.map(pack => pack.id === activePack.id ? {
              ...pack,
              stickers: pack.stickers.map(sticker => sticker.id === selectedSticker.id ? { ...sticker, ...update } : sticker),
            } : pack),
          }))
          refreshResults(value => value + 1)
        } : undefined}
        onRefresh={() => refreshResults(value => value + 1)}
        isOpen={isStickerModalOpen}
        onClose={() => setIsStickerModalOpen(false)}
        sticker={selectedSticker}
        stickers={selectedPackStickers}
        currentIndex={currentStickerIndex}
        onNavigate={index => setSelectedStickerId(selectedPackStickers[index].id)}
      />

      {isMarketplaceModalOpen && readyPacks.length > 0 && <MarketplaceExportModal packs={readyPacks} initialPackId={linePackId}
        onClose={() => setIsMarketplaceModalOpen(false)}
        onExport={handleMarketplaceExport}
        busy={isDownloading}
        error={downloadMessage}
      />}

      {isPlatformModalOpen && readyPacks.length > 0 && <PlatformExportModal packs={readyPacks}
        isOpen={isPlatformModalOpen}
        onClose={() => setIsPlatformModalOpen(false)}
        onExport={handlePlatformExport}
        isExporting={isDownloading && exportingPlatform !== null}
        exportingPlatform={exportingPlatform}
        error={downloadMessage}
      />}

    </main>
  )
}

function ResultsForGeneration() {
  const params = useSearchParams()
  return <ResultsContent key={params.get('generationId')} />
}

export default function ResultsPage() {
  return <Suspense><ResultsForGeneration /></Suspense>
}
