'use client'

import Image from 'next/image'
import { useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { reactionLabel } from '@/src/lib/locale'

interface StickerThumbnailProps {
  imageUrl: string
  emotion: string | null
  textContent?: string | null
  onClick: () => void
  priority?: boolean
}

export function StickerThumbnail({ imageUrl, emotion, textContent, onClick, priority }: StickerThumbnailProps) {
  const { t } = useLocale()
  const [unavailable, setUnavailable] = useState('')
  const name = reactionLabel(t, emotion)
  return (
    <button type="button" onClick={onClick}
      aria-label={[t(`View ${name} sticker`, `查看「${name}」貼圖`, `「${name}」のスタンプを見る`, `ดูสติกเกอร์${name}`), textContent].filter(Boolean).join(' · ')}
      className="aspect-square rounded-2xl bg-[#fff7e7] p-1 hover:bg-[#ffeabf] transition-colors">
      {unavailable === imageUrl
        ? <span>{t('Tap to retry', '點一下重試', '再読み込み')}</span>
        : <Image src={imageUrl} alt={name} width={370} height={320} unoptimized
            className="size-full object-contain" loading={priority ? 'eager' : 'lazy'} onError={() => setUnavailable(imageUrl)} />}
    </button>
  )
}

export function StickerThumbnailSkeleton() {
  return <div className="aspect-square animate-pulse rounded-2xl bg-muted" />
}
