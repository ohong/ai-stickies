'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { SendSticker } from '@/src/components/results/send-sticker'
import { StylePreviewCard } from '@/src/components/styles/style-preview-card'
import { StylePreviewGridSkeleton } from '@/src/components/styles/style-preview-skeleton'
import { PACK_PRICE } from '@/src/constants/pack-price'
import type { GeneratedPreview } from '@/src/hooks/use-generation'
import { parseApiResponse } from '@/src/lib/utils/http'
import type { PackOrderStatus } from '@/src/types/pack-order'

interface GenerationData {
  generation: { id: string; status: string }
  completedStyleIds?: string[]
  orders?: PackOrderStatus[]
  checkoutAvailable: boolean
  previews: GeneratedPreview[]
}

function StylesContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const generationId = searchParams.get('generationId')
  const restoredStyle = searchParams.get('selected')
  const canceled = searchParams.get('checkout') === 'canceled'
  const [generationData, setGenerationData] = useState<GenerationData>()
  const [error, setError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [selection, setSelection] = useState<{ generationId: string; previewId: string }>()
  const [isSubmitting, setIsSubmitting] = useState(false)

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
    async function fetchGeneration() {
      let shouldRetry = true
      try {
        const response = await fetch(`/api/generations/${generationId}`, { signal: controller.signal })
        shouldRetry = response.status === 429 || response.status >= 500
        const data = await parseApiResponse<GenerationData>(response, 'Failed to load previews')
        if (controller.signal.aborted) return
        setError('')
        setGenerationData(data)
        if (['pending', 'processing'].includes(data.generation.status)) {
          timer = setTimeout(fetchGeneration, 2500)
        }
      } catch (cause) {
        if (controller.signal.aborted) return
        setError(cause instanceof Error ? cause.message : 'Failed to load previews')
        if (shouldRetry) timer = setTimeout(fetchGeneration, 5000)
      }
    }

    void fetchGeneration()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [generationId])

  const data = generationData?.generation.id === generationId ? generationData : undefined
  const selectionId = selection?.generationId === generationId ? selection?.previewId : restoredStyle
  const selected = data?.previews.find(preview => preview.id === selectionId)
  const selectedPaid = selected && (
    data?.orders?.some(order => order.previewId === selected.id && order.purchaseStatus === 'paid') ||
    data?.completedStyleIds?.includes(selected.id)
  )
  const waiting = Boolean(data && ['pending', 'processing'].includes(data.generation.status))
  const isLoading = Boolean(generationId && !error && (!data || (waiting && !data.previews.length)))

  async function checkout() {
    if (!generationId || !selected || !data || isSubmitting) return
    const query = new URLSearchParams({ generationId, selected: selected.id })
    const results = `/create/results?${query}`
    if (selectedPaid) {
      router.push(results)
      return
    }
    if (!data.checkoutAvailable) return

    setSubmitError('')
    setIsSubmitting(true)
    try {
      const response = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generationId, previewId: selected.id }),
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
      if (!response.ok || !payload?.url) throw new Error(payload?.error || 'Could not open checkout. Try again.')
      window.location.assign(payload.url)
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : 'Could not open checkout. Try again.')
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-border bg-background/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:h-16 sm:px-6">
          <Link href="/" className="font-bold text-foreground">AI Stickies</Link>
          <Link href="/history" className="text-sm text-muted-foreground hover:underline">History</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 pb-28 pt-20 sm:px-6 sm:pb-12 sm:pt-24">
        {isLoading ? (
          <>
            <h1 className="mb-6 text-center text-3xl font-bold">Loading your previews</h1>
            <StylePreviewGridSkeleton />
          </>
        ) : !data?.previews.length ? (
          <div className="mx-auto max-w-md space-y-4 text-center">
            <h1 className="text-2xl font-bold">
              {error || (generationId ? 'No previews available' : 'No generation ID provided')}
            </h1>
            <Button onClick={() => router.push('/create')}>Back to Create</Button>
          </div>
        ) : (
          <>
            <div className="mb-6 text-center sm:mb-8">
              <h1 className="mb-3 text-balance text-3xl font-bold sm:text-4xl">Choose your sticker style</h1>
              <p className="text-muted-foreground">Your previews are free. Choose one style for a pack of 10 stickers.</p>
              {!data.checkoutAvailable && (
                <p className="mt-3 text-muted-foreground">Pack purchases are temporarily unavailable. You can still save your first preview.</p>
              )}
              {canceled && <p role="status" className="mt-3">Checkout canceled. Your style is still selected.</p>}
              {error && <p role="status" className="mt-3">Reconnecting to get the latest previews.</p>}
            </div>

            <fieldset className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5" disabled={isSubmitting}>
              <legend className="sr-only">Sticker style</legend>
              {data.previews.map(preview => (
                <StylePreviewCard
                  key={preview.id}
                  id={preview.id}
                  styleName={preview.styleName}
                  description={preview.description}
                  previewUrl={preview.previewUrl}
                  isSelected={selected?.id === preview.id}
                  onSelect={previewId => {
                    if (generationId) setSelection({ generationId, previewId })
                    setSubmitError('')
                  }}
                />
              ))}
            </fieldset>

            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-sm sm:static sm:border-0 sm:bg-transparent sm:pb-3">
              {submitError && <p role="alert" className="mb-2 text-center text-sm text-destructive">{submitError}</p>}
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button asChild variant="outline" size="lg"><Link href="/create">Back</Link></Button>
                {(data.checkoutAvailable || selectedPaid) && (
                  <Button size="lg" onClick={checkout} disabled={!selected || isSubmitting} className="flex-1 sm:flex-none">
                    {isSubmitting ? 'Opening checkout...' : selectedPaid ? 'View your pack' : `Buy 10 stickers · ${PACK_PRICE}`}
                  </Button>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <p className="text-sm text-muted-foreground">Keep your first preview</p>
              <SendSticker key={data.previews[0].id} url={data.previews[0].previewUrl} name={data.previews[0].styleName} />
            </div>
          </>
        )}
      </main>
    </div>
  )
}

export default function StylesPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center">Loading your previews</p>}>
      <StylesContent />
    </Suspense>
  )
}
