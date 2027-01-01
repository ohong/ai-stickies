'use client'

import { PublishingGuide } from '@/src/components/studio/publishing-guide'
import { isLineCount, LINE_SPECS } from '@/src/constants/line-specs'
import { useState } from 'react'
import Image from 'next/image'
import { useLocale } from '@/app/components/locale-provider'
import { reactionLabel, styleLabel } from '@/src/lib/locale'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'

type Pack = {
  id: string
  styleName: string
  stickers: { id: string; imageUrl: string; emotion: string | null }[]
}

function initialSelection(pack: Pack) {
  const count = isLineCount(pack.stickers.length) ? pack.stickers.length : 8
  return pack.stickers.slice(0, count).map(sticker => sticker.id)
}

export function MarketplaceExportModal({
  packs,
  initialPackId,
  onClose,
  onExport,
  busy,
  error,
}: {
  packs: Pack[]
  initialPackId?: string
  onClose: () => void
  onExport: (id: string, selection: string[]) => void
  busy: boolean
  error: string | null
}) {
  const { t } = useLocale()
  const initial = packs.find(p => p.id === initialPackId) ?? packs[0]
  const [packId, setPackId] = useState(initial.id)
  const [selection, setSelection] = useState(initialSelection(initial))
  const pack = packs.find(p => p.id === packId)
  if (!pack) return null
  const sizes = LINE_SPECS.pack.counts.filter(count => count <= pack.stickers.length)
  const allowed = sizes.join(' / ')
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader className="pr-8">
          <DialogTitle>
            {t('Export for LINE Marketplace', '匯出至 LINE 原創市集', 'LINE Creators Market用に保存')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'The first four selected images form the cover. The first is the chat icon. Submit the static ZIP to LINE separately.',
              '前四張組成封面，第一張是聊天室圖示。請另外將靜態 ZIP 送交 LINE。',
              '先頭4枚からメイン画像を作り、1枚目をタブ画像にします。静止画ZIPを別途LINEに申請してください。',
              'สี่รูปแรกเป็นภาพปก รูปแรกเป็นไอคอนแชต ส่ง ZIP ภาพนิ่งให้ LINE แยกต่างหาก'
            )}
          </DialogDescription>
        </DialogHeader>
        <label>
          {t('Sticker pack', '貼圖組', 'スタンプセット')}
          <select
            className="ml-2 rounded-xl bg-white p-3 border"
            value={packId}
            disabled={busy}
            onChange={e => {
              const next = packs.find(p => p.id === e.target.value)!
              setPackId(next.id)
              setSelection(initialSelection(next))
            }}
          >
            {packs.map(p => (
              <option value={p.id} key={p.id}>
                {styleLabel(t, p.styleName)}
              </option>
            ))}
          </select>
        </label>
        {sizes.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {sizes.map(n => (
              <button
                key={n}
                className="quiet-action"
                disabled={busy}
                onClick={() => setSelection(pack.stickers.slice(0, n).map(sticker => sticker.id))}
              >
                {t(`First ${n}`, `前 ${n} 張`, `先頭${n}枚`, `${n} รูปแรก`)}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {pack.stickers.map((s, index) => (
            <label
              key={s.id}
              className="rounded-xl border p-2 cursor-pointer has-checked:bg-secondary has-disabled:opacity-60"
            >
              <Image unoptimized src={s.imageUrl} width={90} height={80} alt="" />
              <input
                type="checkbox"
                className="size-5"
                checked={selection.includes(s.id)}
                disabled={busy || (selection.length >= sizes[sizes.length - 1] && !selection.includes(s.id))}
                onChange={e =>
                  setSelection(e.target.checked ? [...selection, s.id] : selection.filter(id => id !== s.id))
                }
              />{' '}
              {s.emotion ? reactionLabel(t, s.emotion) : index + 1}
            </label>
          ))}
        </div>
        <p aria-live="polite">
          {t(
            `Selected ${selection.length}. Choose ${allowed}.`,
            `已選 ${selection.length} 張，請選 ${allowed} 張。`,
            `${selection.length}枚選択中。${allowed}枚選んでください。`,
            `เลือกแล้ว ${selection.length} รูป กรุณาเลือก ${allowed} รูป`
          )}
        </p>
        <PublishingGuide />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <button
          className="action"
          disabled={busy || !isLineCount(selection.length)}
          onClick={() =>
            onExport(
              packId,
              pack.stickers.filter(s => selection.includes(s.id)).map(s => s.id)
            )
          }
        >
          {t('Download Marketplace ZIP', '下載市集 ZIP 檔', '申請用ZIPを保存')}
        </button>
      </DialogContent>
    </Dialog>
  )
}
