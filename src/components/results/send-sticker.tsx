'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Icon } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { decode, removeFlatBackground } from '@/src/lib/studio/canvas'
import { stickerPng } from '@/src/lib/studio/line-export'
import { makeSubject, type Design, type Subject } from '@/src/lib/studio/paint'
import { StickerEditor, type StudioControls } from '../studio/editor'
import { KeepButton, ShareFile } from '../studio/share-file'
import '../studio/editor.css'

interface SendStickerProps {
  url: string
  name: string
  preview?: StudioControls
  disabled?: boolean
  onRefresh?: () => void
}

export function SendSticker(props: SendStickerProps) {
  return <StickerFile key={props.url} {...props} />
}

function StickerFile({ url, name, preview, disabled, onRefresh }: SendStickerProps) {
  const { t } = useLocale()
  const [original, setOriginal] = useState<{ blob: Blob; subject?: Subject; line?: Blob }>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const [remix, setRemix] = useState(false)
  const [design, change] = useState<Design>({ theme: '', caption: '' })
  const editable = !!preview
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) throw new Error('Could not load sticker')
      const blob = await response.blob()
      if (!blob.size || !blob.type.startsWith('image/')) throw new Error('Invalid sticker')
      if (controller.signal.aborted) return
      let source: HTMLCanvasElement | undefined
      try {
        source = await decode(blob)
        if (!removeFlatBackground(source)) throw new Error('No transparent background')
        const subject = makeSubject(source)
        const line = editable ? undefined : await stickerPng(source)
        if (!controller.signal.aborted) setOriginal({ blob, subject, line })
      } catch {
        // Existing purchases must stay downloadable even when local canvas editing is unavailable.
        if (!controller.signal.aborted) setOriginal({ blob })
      } finally {
        if (source) source.width = 0
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [url, attempt, editable])

  const rawPreview = preview && (
    <Image
      src={url}
      alt={name}
      className="big-sticker"
      width={370}
      height={320}
      unoptimized
      onLoad={preview.onReady}
    />
  )
  if (failed)
    return (
      <div role="alert">
        {rawPreview}
        <p>
          {t(
            'We couldn’t prepare this sticker for sharing. Try again or open the original.',
            '暫時無法分享這張貼圖。請再試一次或開啟原圖。',
            '共有の準備ができませんでした。もう一度試すか、元の画像を開いてください。'
          )}
        </p>
        {!disabled && (
          <a className="text-link mr-4" href={url} target="_blank" rel="noreferrer">
            {t('Open original', '開啟原圖', '元の画像を開く')}
          </a>
        )}
        <button
          type="button"
          disabled={disabled}
          className="text-link"
          onClick={() => {
            setFailed(false)
            onRefresh?.()
            retry(attempt + 1)
          }}
        >
          {t('Try again', '再試一次', 'もう一度試す')}
        </button>
      </div>
    )
  if (preview) {
    if (!original)
      return <div className="big-sticker grid place-items-center">{t('Loading…', '載入中…', '読み込み中…')}</div>
    const fallback = (
      <div>
        {rawPreview}
        <p className="send-hint">
          {t(
            'Editing is unavailable. You can still save the original.',
            '目前無法編輯，仍可儲存原圖。',
            '編集できませんが、元の画像は保存できます。'
          )}
        </p>
        <ShareFile image={original.blob} lineImage={null} name={name} disabled={disabled} />
      </div>
    )
    return original.subject ? (
      <StickerEditor subject={original.subject} name={name} {...preview} disabled={disabled} fallback={fallback} />
    ) : (
      fallback
    )
  }

  const line = original?.line
  return (
    <div>
      <ShareFile image={original?.blob} lineImage={line ?? null} name={name} disabled={disabled} />
      {line && original?.subject && (
        <div className="editor-tools">
          <button type="button" className="studio-tool" disabled={disabled} onClick={() => setRemix(true)}>
            <Icon name="sparkle" size={18} />
            {t('Remix a copy', '用副本改圖', 'コピーをアレンジ')}
          </button>
          <KeepButton disabled={disabled} getItems={async () => [{ file: line, name }]} />
          {remix && (
            <Dialog open onOpenChange={setRemix}>
              <DialogContent onKeyDown={e => e.stopPropagation()}>
                <DialogTitle className="heading">{t('Remix a copy', '用副本改圖', 'コピーをアレンジ')}</DialogTitle>
                <DialogDescription>
                  {t('Your original pack stays the same.', '原貼圖組不會變更。', '元のセットは変わりません。')}
                </DialogDescription>
                <StickerEditor name={name} subject={original.subject} design={design} change={change} />
              </DialogContent>
            </Dialog>
          )}
        </div>
      )}
    </div>
  )
}
