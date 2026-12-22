'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { StickerThumbnail, StickerThumbnailSkeleton } from './sticker-thumbnail'
import { useLocale } from '@/app/components/locale-provider'
import { styleLabel } from '@/src/lib/locale'
import { DownloadPackButton } from './download-buttons'

interface StickerData {
  id: string
  sequenceNumber: number
  imageUrl: string
  emotion: string | null
  hasText: boolean
  textContent: string | null
}

interface StickerPackCardProps {
  expected?: number
  styleName: string
  stickers: StickerData[]
  onStickerClick: (sticker: StickerData, index: number) => void
  onDownload?: () => void
  isDownloading?: boolean
  currentDownload?: string | null
}

export function StickerPackCard({
  expected,
  styleName,
  stickers,
  onStickerClick,
  onDownload,
  isDownloading,
  currentDownload,
}: StickerPackCardProps) {
  const { t } = useLocale()
  const sortedStickers = [...stickers].sort((a, b) => a.sequenceNumber - b.sequenceNumber)

  return (
    <Card className="overflow-hidden">
      <CardHeader className="px-4 sm:px-6 pb-3">
        <div className="flex items-center flex-wrap justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-base sm:text-lg font-semibold text-foreground truncate">
              {styleLabel(t, styleName)}
            </CardTitle>
            <p className="text-base text-muted-foreground tabular-nums">{t(`${stickers.length} stickers`, `${stickers.length} 張貼圖`, `${stickers.length}枚`, `สติกเกอร์ ${stickers.length} รูป`)}</p>
          </div>
          {onDownload && <DownloadPackButton
            packName={styleName}
            onDownload={onDownload}
            isDownloading={isDownloading}
            currentDownload={currentDownload}
          />}
        </div>
      </CardHeader>

      <CardContent className="px-4 sm:px-6">
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-4 gap-2 sm:gap-3">
          {sortedStickers.map((sticker, index) => (
            <StickerThumbnail
              key={sticker.id}
              imageUrl={sticker.imageUrl}
              emotion={sticker.emotion}
              textContent={sticker.textContent}
              onClick={() => onStickerClick(sticker, index)}
              priority={index < 3}
            />
          ))}
          {Array.from({ length: Math.max(0, (expected ?? 0) - stickers.length) }, (_, index) => (
            <StickerThumbnailSkeleton key={index} />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function StickerPackCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="px-4 sm:px-6 pb-3">
        <div className="flex items-center justify-between">
          <div className="h-6 w-32 bg-muted rounded" />
          <div className="h-8 w-28 bg-muted rounded-full" />
        </div>
        <div className="h-4 w-20 bg-muted rounded mt-1" />
      </CardHeader>

      <CardContent className="px-4 sm:px-6">
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-4 gap-2 sm:gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <StickerThumbnailSkeleton key={i} />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
