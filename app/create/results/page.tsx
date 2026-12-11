'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Download, Sparkles, Store, Loader2, History } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { useDownload } from '@/src/hooks/use-download'
import { parseApiResponse } from '@/src/lib/utils/http'
import { StickerPackCard, StickerPackCardSkeleton } from '@/src/components/results/sticker-pack-card'
import { StickerModal } from '@/src/components/results/sticker-modal'
import { DownloadAllButton } from '@/src/components/results/download-buttons'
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
  hasText: boolean
  textContent: string | null
}

interface PackData {
  id: string
  styleName: string
  stickersCompleted: number
  stickers: StickerData[]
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
  repairPending?: boolean
  errors: string[]
  totalStickersPerPack: number
}

function ResultsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const generationId = searchParams.get('generationId')
  const selectedPreview = searchParams.get('selected')
  const checkoutReturned = searchParams.get('checkout') === 'success'

  const [revision, refreshResults] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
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
    downloadError,
    currentDownload,
    downloadPack,
    downloadAll,
    downloadSingleSticker,
    downloadMarketplaceZip,
    downloadPlatformExport,
    clearError,
  } = useDownload()

  useEffect(() => {
    if (!generationId) return

    let isMounted = true
    let timer: ReturnType<typeof setTimeout>
    const paymentPollUntil = Date.now() + 60_000

    async function fetchResults() {
      let shouldRetry = true
      try {
        const response = await fetch(`/api/generations/${generationId}/results`)
        shouldRetry = response.status === 429 || response.status >= 500
        const data = await parseApiResponse<ResultsData>(
          response,
          'Failed to load results'
        )
        if (!isMounted) return
        setResultsData(data)
        setError(null)

        const confirming = checkoutReturned && data.orders?.some(order =>
          order.previewId === selectedPreview && order.purchaseStatus === 'pending')
        if ((confirming && Date.now() < paymentPollUntil) || data.repairPending || data.status === 'processing' || data.status === 'pending' ||
          data.orders?.some(order => order.jobStatus === 'queued' || order.jobStatus === 'running')) {
          timer = setTimeout(fetchResults,2500)
        }
      } catch (err) {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : 'Failed to load')
        if (shouldRetry) timer = setTimeout(fetchResults, 5000)
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    fetchResults()

    return () => {
      isMounted = false
      clearTimeout(timer)
    }
  }, [checkoutReturned, generationId, revision, selectedPreview])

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
    } catch (cause) {
      setRetryError(cause instanceof Error ? cause.message : 'Could not restart your pack')
    } finally {
      setRetrying(false)
    }
  }

  const handleStickerClick = (sticker: StickerData) => {
    setSelectedStickerId(sticker.id)
    setIsStickerModalOpen(true)
  }

  const handleDownloadPack = async (packId: string, packName: string) => {
    await downloadPack(packId, packName)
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
      <div className="min-h-dvh bg-background">
        <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-sm border-b border-border">
          <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-14 sm:h-16">
              <Link href="/" className="flex items-center gap-2">
                <div className="size-7 rounded-lg bg-primary flex items-center justify-center">
                  <svg className="size-4 text-primary-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <span className="font-bold text-foreground">AI Stickies</span>
              </Link>
              <Link href="/history" className="text-sm text-muted-foreground hover:underline">History</Link>
            </div>
          </div>
        </header>
        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12">
          <div className="text-center mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-3 text-balance">
              Loading Your Stickers...
            </h1>
          </div>
          <div className="space-y-6">
            <StickerPackCardSkeleton />
            <StickerPackCardSkeleton />
          </div>
        </main>
      </div>
    )
  }

  if (!resultsData) {
    return (
      <div className="min-h-dvh bg-background flex flex-col items-center justify-center px-4">
        <div className="text-center max-w-md">
          <div className="size-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl text-destructive">!</span>
          </div>
          <h2 className="text-xl font-semibold text-foreground mb-2">
            {!generationId ? 'No generation ID provided' : error || 'Results not found'}
          </h2>
          <p className="text-muted-foreground mb-6">
            The generation may have expired or there was an error loading it.
          </p>
          <Button onClick={() => router.push('/create')}>
            <ArrowLeft className="size-4 mr-2" />
            Back to Create
          </Button>
        </div>
      </div>
    )
  }

  const { packs, status, totalStickersPerPack, orders = [] } = resultsData
  const confirming = checkoutReturned && orders.some(order =>
    order.previewId === selectedPreview && order.purchaseStatus === 'pending')
  const failedOrders = orders.filter(order => order.purchaseStatus === 'paid' && order.jobStatus === 'failed')
  const readyPacks = packs.filter(p => p.ready)
  const totalStickers = packs.reduce((sum, pack) => sum + pack.stickers.length, 0)
  const expectedStickers = Math.max((resultsData.expectedPacks ?? packs.length) * totalStickersPerPack, totalStickersPerPack)
  const progressValue = status === 'completed'
    ? 100
    : Math.min(100, Math.round((totalStickers / expectedStickers) * 100))
  const isProcessing = status === 'processing' || status === 'pending' ||
    orders.some(order => order.jobStatus === 'queued' || order.jobStatus === 'running')

  const activePack = packs.find(p => p.stickers.some(s => s.id === selectedStickerId))
  const selectedPackStickers = activePack?.stickers ?? []
  const currentStickerIndex = selectedPackStickers.findIndex(s => s.id === selectedStickerId)
  const selectedSticker = selectedPackStickers[currentStickerIndex] ?? null
  return (
    <div className="min-h-dvh bg-background">
      {status === 'completed' && readyPacks.length > 0 && !confirming && <Confetti />}

      <header className="fixed top-0 left-0 right-0 z-40 bg-background/80 backdrop-blur-sm border-b border-border">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16">
            <Link href="/" className="flex items-center gap-2">
              <div className="size-7 rounded-lg bg-primary flex items-center justify-center">
                <svg className="size-4 text-primary-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <span className="font-bold text-foreground">AI Stickies</span>
            </Link>
            <Link href="/history" className="text-sm text-muted-foreground hover:underline">History</Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-20 sm:pt-24 pb-44 sm:pb-12">
        <div className="text-center mb-6 sm:mb-8">
          <span className="text-primary font-medium text-xs sm:text-sm uppercase tracking-widest">
            {confirming ? 'Payment' : isProcessing ? 'Generating' : status === 'failed' ? 'Needs attention' : 'Complete'}
          </span>
          <h1 className="mt-1 sm:mt-2 text-2xl sm:text-3xl md:text-4xl font-bold text-foreground mb-2 sm:mb-3 text-balance">
            {confirming
              ? 'Confirming your payment'
              : isProcessing
              ? 'Making your stickers'
              : status === 'failed'
                ? 'Sticker Pack Generation Failed'
                : readyPacks.length === 1 ? 'Your Sticker Pack Is Ready' : 'Your Sticker Packs Are Ready'}
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto text-pretty">
            {confirming
              ? 'Your pack will start when Stripe confirms your payment.'
              : isProcessing
              ? `${totalStickers} sticker${totalStickers !== 1 ? 's' : ''} finished so far. You can refresh this page safely.`
              : status === 'failed'
                ? (failedOrders.length ? 'Your purchase is saved.' : 'We couldn’t finish this pack.')
                : `${packs.length} pack${packs.length !== 1 ? 's' : ''} with ${totalStickers} stickers generated.`}
          </p>
        </div>

        {confirming && generationId && (
          <div className="mb-5 flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={() => refreshResults(value => value + 1)}>Check payment status</Button>
            <Button asChild variant="ghost">
              <Link href={`/create/styles?${new URLSearchParams({ generationId, selected: selectedPreview ?? '' })}`}>Return to previews</Link>
            </Button>
          </div>
        )}

        {isProcessing && (
          <div className="mb-5 rounded-xl border border-border bg-card p-4">
            <div className="mb-2 flex items-center justify-between gap-3 text-sm">
              <span className="font-medium text-foreground">Sticker progress</span>
              <span className="text-muted-foreground">{progressValue}%</span>
            </div>
            <Progress value={progressValue} />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {packs.length > 0 ? packs.map((pack) => (
                <div key={pack.id} className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm">
                  <span className="font-medium text-foreground">{pack.styleName}</span>
                  <span className="text-muted-foreground">
                    {pack.stickersCompleted}/{totalStickersPerPack}
                  </span>
                </div>
              )) : (
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                  Preparing your stickers...
                </div>
              )}
            </div>
          </div>
        )}

        {error && <p role="status">Reconnecting to get the latest results.</p>}
        {resultsData.errors.length > 0 && (
          <div className="mb-4 sm:mb-6 rounded-xl border border-destructive/20 bg-destructive/10 p-3 sm:p-4">
            <p className="text-sm font-medium text-destructive">Some stickers need another try</p>
            <ul className="mt-2 space-y-1 text-sm text-destructive/90">
              {resultsData.errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        )}

        {failedOrders.map(order => (
          <section key={order.orderId} className="mb-4 rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold">{order.styleName} pack needs another try</h2>
            {order.canRetry && (
              <Button className="mt-3" onClick={() => retryPack(order.previewId)} disabled={retrying}>
                {retrying ? 'Restarting...' : 'Retry purchased pack'}
              </Button>
            )}
            <p className="mt-3 text-sm text-muted-foreground">
              If you need help with this purchase, <a className="underline" href="https://github.com/ohong/ai-stickies/issues">contact the project</a> and include order {order.orderId}.
            </p>
            {retryError && <p role="alert" className="mt-2 text-sm text-destructive">{retryError}</p>}
          </section>
        ))}

        {!failedOrders.length && resultsData.errors.length > 0 && generationId && (
          <div className="mb-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" onClick={() => router.push(`/create/styles?generationId=${generationId}`)}>
              <Sparkles className="size-4 mr-2" />
              Try Again
            </Button>
            <Button variant="outline" size="lg" onClick={() => router.push('/create')}>
              Create New Stickers
            </Button>
          </div>
        )}

        {downloadError && (
          <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-destructive/10 border border-destructive/20 rounded-xl flex items-center justify-between">
            <p className="text-sm text-destructive">{downloadError}</p>
            <button onClick={clearError} className="text-destructive hover:text-destructive/80 text-sm font-medium ml-2 shrink-0">
              Dismiss
            </button>
          </div>
        )}

        <div className="space-y-4 sm:space-y-6 mb-6 sm:mb-8">
          {packs.map((pack) => (
            <div key={pack.id} className="space-y-2">
              <StickerPackCard
                packId={pack.id}
                styleName={pack.styleName}
                stickers={pack.stickers}
                onStickerClick={handleStickerClick}
                onDownload={pack.ready ? () => handleDownloadPack(pack.id, pack.styleName) : undefined}
                isDownloading={isDownloading}
                currentDownload={currentDownload}
              />
              {pack.repairStatus && <p role="status" className="text-sm">{pack.repairStatus === 'done' ? 'Sticker redrawn.' : pack.repairStatus === 'failed' ? 'Redraw failed. Your original sticker is available.' : 'Redrawing your sticker...'}</p>}
              {pack.ready && <ShareButtons packId={pack.id} shareSlug={pack.shareSlug} packName={pack.styleName} />}
            </div>
          ))}
        </div>

        {/* Desktop action buttons */}
        {!isProcessing && readyPacks.length > 0 && (
        <div className="hidden sm:flex flex-col sm:flex-row items-center justify-center gap-4">
          <DownloadAllButton
            onDownload={handleDownloadAll}
            isDownloading={isDownloading}
            currentDownload={currentDownload}
            packCount={readyPacks.length}
          />

          <Button variant="outline" size="lg" onClick={openPlatformExport} className="min-w-[200px]">
            <Download className="size-4 mr-2" />
            Export for...
          </Button>

          <Button variant="outline" size="lg" onClick={openMarketplace} className="min-w-[200px]">
            <Store className="size-4 mr-2" />
            LINE Marketplace
          </Button>
        </div>
        )}

        <div className="hidden sm:flex justify-center gap-4 mt-6">
          <Button variant="ghost" onClick={() => router.push('/create')}>
            <Sparkles className="size-4 mr-2" />
            Create More Stickers
          </Button>
          <Button variant="ghost" onClick={() => router.push('/history')}>
            <History className="size-4 mr-2" />
            View History
          </Button>
        </div>
      </main>

      {/* Mobile sticky bottom bar */}
      {!isProcessing && readyPacks.length > 0 && (
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-background/95 backdrop-blur-sm border-t border-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden">
        <div className="flex gap-2">
          <DownloadAllButton
            onDownload={handleDownloadAll}
            isDownloading={isDownloading}
            currentDownload={currentDownload}
            packCount={readyPacks.length}
          />
          <Button variant="outline" aria-label="Export for a messaging platform" onClick={openPlatformExport} className="shrink-0">
            <Download className="size-4" />
          </Button>
          <Button variant="outline" aria-label="LINE Marketplace" onClick={openMarketplace} className="shrink-0">
            <Store className="size-4" />
          </Button>
        </div>
        <div className="flex justify-center gap-3 mt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/create')}
            className="text-xs h-8"
            aria-label="Create more stickers"
          >
            <Sparkles className="size-3 mr-1" />
            Create More
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/history')}
            className="text-xs h-8"
            aria-label="View history"
          >
            <History className="size-3 mr-1" />
            History
          </Button>
        </div>
      </div>
      )}

      <StickerModal key={selectedSticker?.id}
        onRedraw={selectedSticker && activePack?.ready && !activePack.repairStatus ? async instruction => {
          const response = await fetch(`/api/packs/${activePack.id}/stickers/${selectedSticker.id}`, {
            method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({instruction})
          })
          await parseApiResponse(response,'Could not start redraw')
          setIsStickerModalOpen(false)
          refreshResults(v => v+1)
        } : undefined}
        onCaption={activePack && selectedSticker ? async caption => {
          const response = await fetch(`/api/packs/${activePack.id}/stickers/${selectedSticker.id}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({caption})
          })
          const update = await parseApiResponse<Pick<StickerData,'imageUrl'|'textContent'|'hasText'>>(response,'Could not save caption')
          setResultsData(prev => prev && ({
            ...prev,
            packs: prev.packs.map(pack => pack.id === activePack.id ? {
              ...pack,
              stickers: pack.stickers.map(sticker => sticker.id === selectedSticker.id ? { ...sticker, ...update } : sticker),
            } : pack),
          }))
          refreshResults(value => value + 1)
        } : undefined}
        isOpen={isStickerModalOpen}
        onClose={() => setIsStickerModalOpen(false)}
        sticker={selectedSticker}
        stickers={selectedPackStickers}
        currentIndex={currentStickerIndex}
        onNavigate={index => setSelectedStickerId(selectedPackStickers[index].id)}
        onDownload={downloadSingleSticker}
        isDownloading={isDownloading}
      />

      {isMarketplaceModalOpen && readyPacks.length > 0 && <MarketplaceExportModal packs={readyPacks} initialPackId={linePackId}
        onClose={() => setIsMarketplaceModalOpen(false)}
        onExport={handleMarketplaceExport}
        busy={isDownloading}
        error={downloadError}
      />}

      {isPlatformModalOpen && readyPacks.length > 0 && <PlatformExportModal packs={readyPacks}
        isOpen={isPlatformModalOpen}
        onClose={() => setIsPlatformModalOpen(false)}
        onExport={handlePlatformExport}
        isExporting={isDownloading && exportingPlatform !== null}
        exportingPlatform={exportingPlatform}
        error={downloadError}
      />}
    </div>
  )
}

export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-background flex items-center justify-center">
          <div className="text-center">
            <div className="size-16 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
              <Loader2 className="size-8 text-primary animate-spin" />
            </div>
            <p className="text-muted-foreground">Loading your stickers...</p>
          </div>
        </div>
      }
    >
      <ResultsContent />
    </Suspense>
  )
}
