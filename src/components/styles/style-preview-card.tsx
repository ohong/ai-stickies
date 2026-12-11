'use client'

import Image from 'next/image'
import { Check } from 'lucide-react'
import { cn } from '@/src/lib/utils/cn'

interface StylePreviewCardProps {
  id: string
  styleName: string
  description: string
  previewUrl: string | null
  isSelected: boolean
  onSelect: (id: string) => void
  disabled?: boolean
  isLoading?: boolean
}

export function StylePreviewCard({
  id,
  styleName,
  description,
  previewUrl,
  isSelected,
  onSelect,
  isLoading, disabled,
}: StylePreviewCardProps) {
  return (
    <label
      className={cn(
        'relative overflow-hidden cursor-pointer rounded-xl border bg-card',
        'has-focus-visible:ring-2 has-focus-visible:ring-primary has-focus-visible:ring-offset-2',
        isSelected
          ? 'ring-2 ring-primary ring-offset-2 bg-secondary/50'
          : 'hover:ring-1 hover:ring-border',
        (isLoading || disabled) && 'opacity-50 cursor-not-allowed'
      )}
    >
      <input
        type="radio"
        name="sticker-style"
        aria-label={`${styleName} style`}
        checked={isSelected}
        disabled={disabled || isLoading}
        onChange={() => onSelect(id)}
        className="absolute inset-0 z-20 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <div
        className={cn(
          'absolute top-3 right-3 z-10 size-6 rounded-full',
          'flex items-center justify-center',
          isSelected
            ? 'bg-primary text-primary-foreground'
            : 'bg-card/80 border-2 border-border'
        )}
      >
        {isSelected && <Check className="size-4" />}
      </div>

      <div className="aspect-square relative bg-secondary">
        {isLoading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="size-12 rounded-full border-2 border-border border-t-primary animate-spin" />
          </div>
        ) : previewUrl ? (
          <Image
            src={previewUrl}
            alt={`${styleName} preview`}
            width={300}
            height={300}
            unoptimized
            sizes="(max-width: 640px) 45vw, (max-width: 1280px) 30vw, 220px"
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-4xl text-muted-foreground">?</div>
          </div>
        )}
      </div>

      <div className="p-3 sm:p-4">
        <h3 className="font-semibold text-sm sm:text-base text-foreground mb-0.5 sm:mb-1">{styleName}</h3>
        <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">{description}</p>
      </div>
    </label>
  )
}
