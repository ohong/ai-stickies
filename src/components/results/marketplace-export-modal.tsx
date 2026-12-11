'use client'

import { useState } from 'react'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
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
  const initial = packs.find((p) => p.id === initialPackId) ?? packs[0]
  const [packId, setPackId] = useState(initial.id)
  const [selection, setSelection] = useState(
    initial.stickers.slice(0, 8).map((s) => s.id)
  )
  const pack = packs.find((p) => p.id === packId)!
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Export for LINE Marketplace</DialogTitle>
          <DialogDescription>
            Choose eight stickers. The ZIP also includes the main image and chat
            tab.
          </DialogDescription>
        </DialogHeader>
        <label>
          Sticker pack{' '}
          <select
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
                {p.styleName}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {pack.stickers.map((s, index) => (
            <label key={s.id} className="rounded border p-1">
              <Image
                unoptimized
                src={s.imageUrl}
                width={90}
                height={80}
                alt=""
              />
              <input
                type="checkbox"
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
              {s.emotion || index + 1}
            </label>
          ))}
        </div>
        <p aria-live="polite">{selection.length} of 8 selected</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button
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
          Download Marketplace ZIP
        </Button>
      </DialogContent>
    </Dialog>
  )
}
