'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useLocale } from '@/app/components/locale-provider'
import { reactionLabel, styleLabel } from '@/src/lib/locale'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'

type Pack = {
  id: string
  styleName: string
  stickers: { id: string; imageUrl: string; emotion: string | null }[]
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
  const initial = packs.find((p) => p.id === initialPackId) ?? packs[0]
  const [packId, setPackId] = useState(initial.id)
  const [selection, setSelection] = useState(
    initial.stickers.slice(0, 8).map((s) => s.id)
  )
  const pack = packs.find((p) => p.id === packId)
  if (!pack) return null
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader className="pr-8">
          <DialogTitle>{t('Export for LINE Marketplace', '匯出至 LINE 原創市集', 'LINE Creators Market用に保存')}</DialogTitle>
          <DialogDescription>
            {t('Pick 8 stickers. The ZIP also includes the main image and chat tab. Uploading to LINE is a separate step.', '選擇 8 張貼圖。ZIP 內也有主要圖片和聊天室標籤圖。請自行上傳至 LINE。', 'スタンプを8枚選んでください。ZIPにはメイン画像とトークルームタブ画像も含まれます。LINEへの登録は別途必要です。')}
          </DialogDescription>
        </DialogHeader>
        <label>
          {t('Sticker pack', '貼圖組', 'スタンプセット')}
          <select className="ml-2 rounded-xl bg-white p-3 border"
            value={packId}
            disabled={busy}
            onChange={(e) => {
              const next = packs.find((p) => p.id === e.target.value)!
              setPackId(next.id)
              setSelection(next.stickers.slice(0, 8).map((s) => s.id))
            }}
          >
            {packs.map((p) => (
              <option value={p.id} key={p.id}>
                {styleLabel(t, p.styleName)}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {pack.stickers.map((s, index) => (
            <label key={s.id} className="rounded-xl border p-2 cursor-pointer has-checked:bg-secondary has-disabled:opacity-60">
              <Image
                unoptimized
                src={s.imageUrl}
                width={90}
                height={80}
                alt=""
              />
              <input
                type="checkbox" className="size-4"
                checked={selection.includes(s.id)}
                disabled={busy || (selection.length >= 8 && !selection.includes(s.id))}
                onChange={(e) =>
                  setSelection(
                    e.target.checked
                      ? [...selection, s.id]
                      : selection.filter((id) => id !== s.id)
                  )
                }
              />{' '}
              {s.emotion ? reactionLabel(t, s.emotion) : index + 1}
            </label>
          ))}
        </div>
        <p aria-live="polite">{t(`${selection.length} of 8 selected`, `已選 ${selection.length} / 8 張`, `8枚中${selection.length}枚選択`)}</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button className="action"
          disabled={busy || selection.length !== 8}
          onClick={() =>
            onExport(
              packId,
              pack.stickers
                .filter((s) => selection.includes(s.id))
                .map((s) => s.id)
            )
          }
        >
          {t('Download Marketplace ZIP', '下載市集 ZIP 檔', '申請用ZIPを保存')}
        </button>
      </DialogContent>
    </Dialog>
  )
}
