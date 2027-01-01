'use client'

import Image from 'next/image'
import { Icon } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'

interface StylePreviewCardProps {
  styleName: string
  previewUrl: string
  isSelected: boolean
  onSelect: () => void
}

export function StylePreviewCard({ styleName, previewUrl, isSelected, onSelect }: StylePreviewCardProps) {
  const { t } = useLocale()
  return (
    <label data-selected={isSelected}>
      <input type="radio" name="sticker-style"
        aria-label={t(`${styleName} style`, styleName, styleName, `สไตล์${styleName}`)}
        checked={isSelected} onChange={onSelect} />
      <Image src={previewUrl} alt="" width={140} height={140} unoptimized />
      <span>{styleName}</span>
      {isSelected && <Icon name="check" size={22} />}
    </label>
  )
}
