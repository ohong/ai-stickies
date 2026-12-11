'use client'

import { useState } from 'react'
import { SendSticker } from './send-sticker'
import Image from 'next/image'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/src/lib/utils/cn'

interface StickerData {
  id: string
  imageUrl: string
  emotion: string | null
  textContent: string | null
  editable?: boolean
  sequenceNumber: number
}

interface StickerModalProps {
  isOpen: boolean
  onClose: () => void
  sticker: StickerData | null
  stickers: StickerData[]
  currentIndex: number
  onNavigate: (index: number) => void
  onDownload: (imageUrl: string, emotion: string) => void
  onRedraw?: (instruction: string) => Promise<void>
  onCaption?: (caption: string) => Promise<void>
  isDownloading?: boolean
}

export function StickerModal({
  isOpen,
  onClose,
  sticker,
  stickers,
  currentIndex,
  onNavigate,
  onDownload,
  isDownloading,
  onCaption, onRedraw,
}: StickerModalProps) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (!sticker) return null

  const canGoPrev = currentIndex > 0
  const canGoNext = currentIndex < stickers.length - 1

  const handlePrev = () => {
    if (!saving && canGoPrev) onNavigate(currentIndex - 1)
  }

  const handleNext = () => {
    if (!saving && canGoNext) onNavigate(currentIndex + 1)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return
    if (e.key === 'ArrowLeft') handlePrev()
    if (e.key === 'ArrowRight') handleNext()
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent
        className="max-w-2xl max-h-[90dvh] overflow-y-auto p-0 !rounded-t-2xl sm:!rounded-2xl !pb-[env(safe-area-inset-bottom)]"
        onKeyDown={handleKeyDown}
      >
        <DialogHeader className="p-4 pb-0">
          <DialogTitle className="text-center text-balance">
            {sticker.emotion || `Sticker ${sticker.sequenceNumber}`}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Preview sticker {sticker.sequenceNumber} of {stickers.length}. Use the previous and next buttons to browse the pack.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <button
            onClick={handlePrev}
            disabled={!canGoPrev || saving}
            className={cn(
              'absolute left-2 top-1/2 -translate-y-1/2 z-10',
              'size-11 sm:size-10 rounded-full bg-card/90 shadow-md',
              'flex items-center justify-center',
              'active:scale-95 transition-transform',
              canGoPrev
                ? 'hover:bg-card cursor-pointer'
                : 'opacity-30 cursor-not-allowed'
            )}
            aria-label="Previous sticker"
          >
            <ChevronLeft className="size-5 text-foreground" />
          </button>

          <button
            onClick={handleNext}
            disabled={!canGoNext || saving}
            className={cn(
              'absolute right-2 top-1/2 -translate-y-1/2 z-10',
              'size-11 sm:size-10 rounded-full bg-card/90 shadow-md',
              'flex items-center justify-center',
              'active:scale-95 transition-transform',
              canGoNext
                ? 'hover:bg-card cursor-pointer'
                : 'opacity-30 cursor-not-allowed'
            )}
            aria-label="Next sticker"
          >
            <ChevronRight className="size-5 text-foreground" />
          </button>

          <div className="aspect-square max-h-[50dvh] sm:max-h-[60vh] mx-auto p-4">
            <Image
              unoptimized
              src={sticker.imageUrl}
              alt={sticker.emotion || 'Sticker'}
              width={370}
              height={320}
              sizes="(max-width: 640px) 85vw, 520px"
              loading="eager"
              className="w-full h-full object-contain rounded-xl"
            />
          </div>
        </div>

        <div className="px-4 pb-4 pt-0 space-y-3">
          <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground">
            <span className="tabular-nums">#{sticker.sequenceNumber} of {stickers.length}</span>
            {sticker.textContent && (
              <>
                <span className="size-1 rounded-full bg-border" />
                <span className="italic truncate max-w-[200px]">&quot;{sticker.textContent}&quot;</span>
              </>
            )}
          </div>

          {sticker.editable && onCaption && <form className="flex items-center gap-2" onSubmit={async event => {
            event.preventDefault()
            if (saving) return
            const value = new FormData(event.currentTarget).get('caption')
            setSaving(true)
            setError('')
            try { await onCaption(String(value ?? '')) }
            catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save caption') }
            finally { setSaving(false) }
          }}>
            <input className="min-w-0 flex-1 rounded border p-2" name="caption" aria-label="Sticker caption" defaultValue={sticker.textContent || ''} maxLength={40} />
            <Button disabled={saving}>Save caption</Button>
          </form>}
          {onRedraw && <details><summary>Redraw this sticker</summary>
            <p className="text-sm">One redraw is included with your pack.</p>
            <form className="flex gap-2" onSubmit={async event => {
              event.preventDefault()
              if (saving) return
              const instruction = String(new FormData(event.currentTarget).get('instruction') ?? '')
              setSaving(true)
              setError('')
              try { await onRedraw(instruction) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Redraw failed') }
              finally { setSaving(false) }
            }}>
              <input name="instruction" aria-label="What should change?" placeholder="What should change?" required maxLength={200} />
              <Button disabled={saving}>Redraw</Button>
            </form></details>}
          {error && <p role="alert">{error}</p>}
          <div className="flex flex-wrap justify-center gap-2">
            <SendSticker key={sticker.imageUrl} url={sticker.imageUrl} name={sticker.emotion || 'sticker'} />
            <Button
              onClick={() => onDownload(sticker.imageUrl, sticker.emotion || 'sticker')}
              disabled={isDownloading}
              className="w-full sm:w-auto min-w-[200px] h-12 sm:h-10"
            >
              <Download className="size-4 mr-2" />
              {isDownloading ? 'Downloading...' : 'Download Sticker'}
            </Button>
          </div>

          <div className="flex justify-center gap-2 sm:gap-1.5 pt-2 flex-wrap">
            {stickers.map((s, i) => (
              <button
                key={s.id}
                onClick={() => onNavigate(i)}
                disabled={saving}
                className={cn(
                  'size-3 sm:size-2 rounded-full',
                  i === currentIndex
                    ? 'bg-primary'
                    : 'bg-muted hover:bg-muted-foreground/30'
                )}
                aria-label={`Go to sticker ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
