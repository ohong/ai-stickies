'use client'

import Image from 'next/image'
import { useState } from 'react'
import { SendSticker } from './send-sticker'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { reactionLabel } from '@/src/lib/locale'

interface StickerData {
  id: string
  imageUrl: string
  emotion: string | null
  textContent?: string | null
  editable?: boolean
}

interface StickerModalProps {
  published?: boolean
  isOpen: boolean
  onClose: () => void
  sticker: StickerData | null
  stickers: StickerData[]
  currentIndex: number
  onNavigate: (index: number) => void
  redrawsRemaining?: number
  onRedraw?: (instruction: string) => Promise<void>
  onRefresh?: () => void
  onCaption?: (caption: string) => Promise<void>
}

export function StickerModal({ redrawsRemaining, published, isOpen, onClose, sticker, stickers, currentIndex, onNavigate, onCaption, onRedraw, onRefresh }: StickerModalProps) {
  const { t } = useLocale()
  const [state, setState] = useState<'saving' | 'saved' | 'error' | 'idle'>('idle')
  const [draft, setDraft] = useState<string>()
  if (!sticker) return null
  const unedited = sticker.textContent ?? ''
  const dirty = draft !== undefined && draft.trim() !== unedited
  const saving = state === 'saving'
  const title = reactionLabel(t, sticker.emotion)
  const count = stickers.length

  function navigate(target: number) {
    if (!saving && target >= 0 && target < count) onNavigate(target)
  }
  async function save(event: React.FormEvent<HTMLFormElement>, action: (value: string) => Promise<void>) {
    event.preventDefault()
    if (saving) return
    const value = String(new FormData(event.currentTarget).get('value') ?? '')
    setState('saving')
    try {
      await action(value.trim())
      setDraft(undefined)
      setState('saved')
    } catch { setState('error') }
  }

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open && !saving) onClose() }}>
      <DialogContent className="sm:max-w-xl max-h-[90dvh] overflow-y-auto" onKeyDown={event => {
        if (event.target instanceof HTMLInputElement) return
        if (event.key === 'ArrowLeft') navigate(currentIndex - 1)
        if (event.key === 'ArrowRight') navigate(currentIndex + 1)
      }}>
        <DialogHeader className="px-9">
          <DialogTitle className="text-center">{title}</DialogTitle>
          <DialogDescription className="text-center">
            {t(`#${currentIndex + 1} of ${count}`, `第 ${currentIndex + 1} 張，共 ${count} 張`, `${count}枚中${currentIndex + 1}枚目`, `รูปที่ ${currentIndex + 1} จาก ${count}`)}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between">
          <button className="grid place-items-center size-11 rounded-full border bg-white shrink-0 disabled:opacity-30"
            onClick={() => navigate(currentIndex - 1)} disabled={saving || currentIndex === 0}
            aria-label={t('Previous sticker', '上一張貼圖', '前のスタンプ')}><Icon name="left" /></button>
          <Image src={sticker.imageUrl} alt={title} width={370} height={320} unoptimized loading="eager"
            className="min-w-0 max-h-[32svh] object-contain" />
          <button className="grid place-items-center size-11 rounded-full border bg-white shrink-0 disabled:opacity-30"
            onClick={() => navigate(currentIndex + 1)} disabled={saving || currentIndex === count - 1}
            aria-label={t('Next sticker', '下一張貼圖', '次のスタンプ')}><Icon name="right" /></button>
        </div>
        <SendSticker url={sticker.imageUrl} name={title} disabled={saving || dirty} onRefresh={onRefresh} />
        {dirty && <p role="status">{t('Save or discard your edits before sharing.', '請先儲存或取消修改，再分享貼圖。', '共有する前に変更を保存するか、元に戻してください。')}</p>}
        {published && (onCaption || onRedraw) && <p className="text-center text-balance text-muted-foreground">
          {t('Edits also change the public pack. Unpublish it first to keep changes private.', '編輯內容也會更新公開的貼圖組。想保密，請先取消公開。', '編集は公開中のセットにも反映されます。非公開にするには、先に公開を停止してください。')}
        </p>}
        {sticker.editable && onCaption && <details className="editor">
          <summary>{t('Edit message', '編輯文字', '文字を編集')}</summary>
          <form onSubmit={event => save(event, onCaption)}>
            <input aria-label={t('Sticker caption', '貼圖文字', 'スタンプの文字')} name="value" value={draft ?? unedited}
              disabled={saving} onChange={e => { setDraft(e.target.value); setState('idle') }} maxLength={40} />
            {dirty && <button type="button" disabled={saving} onClick={() => { setDraft(undefined); setState('idle') }}>{t('Discard', '取消修改', '元に戻す')}</button>}
            <button disabled={saving || !dirty}>{t('Save caption', '儲存文字', '文字を保存')}</button>
          </form>
        </details>}
        {onRedraw && !dirty && <details className="editor">
          <summary>{t('Redraw this sticker', '重畫這張貼圖', '描き直す')}</summary>
          <p>{t(`This replaces the sticker. Redraws left: ${redrawsRemaining}`, `這張貼圖會被取代。剩餘重畫次數：${redrawsRemaining}`, `このスタンプが置き換わります。残り${redrawsRemaining}回`, `รูปใหม่จะแทนที่รูปเดิม วาดใหม่ได้อีก ${redrawsRemaining} ครั้ง`)}</p>
          <form onSubmit={event => save(event, onRedraw)}>
            <input name="value" required pattern=".*\S.*" maxLength={200} disabled={saving}
              aria-label={t('What should change?', '想改哪裡？', 'どこを変えますか？')}
              placeholder={t('What should change?', '想改哪裡？', 'どこを変えますか？')} />
            <button disabled={saving}>{t('Redraw', '重畫', '描き直す')}</button>
          </form>
        </details>}
        {saving && <p role="status">{t('Saving…', '儲存中…', '保存中…')}</p>}
        {state === 'saved' && <p role="status">{t('Saved', '已儲存', '保存しました')}</p>}
        {state === 'error' && <p role="alert">{t('Couldn’t save changes. Refresh the page to check the sticker.', '無法儲存，請重新整理頁面確認貼圖。', '保存できませんでした。ページを更新してご確認ください。')}</p>}
      </DialogContent>
    </Dialog>
  )
}
