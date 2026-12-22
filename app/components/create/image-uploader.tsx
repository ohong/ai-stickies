'use client'

import { useRef, useState } from 'react'
import { storageConfig } from '@/src/lib/config'
import { Icon, Mascot } from '../brand'
import { useLocale } from '../locale-provider'

interface UploaderProps {
  onUpload: (file: File) => Promise<boolean>
  isUploading: boolean
  disabled: boolean
}

export function ImageUploader({ onUpload, isUploading, disabled }: UploaderProps) {
  const { t } = useLocale()
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const busy = disabled || isUploading
  const max = storageConfig.maxUploadSizeMb
  return (
    <div className="uploader" data-dragging={dragging}
      onDragOver={e => { e.preventDefault(); if (!busy) setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => {
        e.preventDefault()
        setDragging(false)
        if (!busy && e.dataTransfer.files[0]) void onUpload(e.dataTransfer.files[0])
      }}>
      <input hidden ref={input} type="file"
        accept={[...storageConfig.allowedMimeTypes, 'image/heic', 'image/heif'].join(',')}
        disabled={busy}
        onChange={e => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) void onUpload(file)
        }} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()}>
        <Mascot pose="photo" size={144} className={isUploading ? 'painting' : ''} />
        <span className="action action-large">
          <Icon name="photo" />
          {isUploading ? t('Uploading…', '上傳中…', 'アップロード中…') : t('Choose a photo', '選擇照片', '写真を選ぶ')}
        </span>
        <span className="mt-5 hidden sm:inline">{t('Or drop your photo here', '也可以把照片拖到這裡', '写真をここにドロップすることもできます')}</span>
        <span className="mt-3 text-base text-muted-foreground sm:mt-1">
          {t(`JPG, PNG, or WebP up to ${max}MB`, `JPG、PNG 或 WebP，最大 ${max} MB`, `JPG、PNG、WebP（${max}MBまで）`, `JPG, PNG หรือ WebP ขนาดไม่เกิน ${max} MB`)}
        </span>
      </button>
    </div>
  )
}
