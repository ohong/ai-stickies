'use client'

import { useCallback, useRef, useState, type PointerEvent } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { asSubject, cutout, type Cut } from '@/src/lib/studio/cutout'
import { pixels, surface } from '@/src/lib/studio/canvas'
import type { Subject } from '@/src/lib/studio/paint'
import type { Words } from '@/src/lib/studio/themes'

export interface PhotoCut {
  photo: HTMLCanvasElement
  cut: HTMLCanvasElement
  mode: Cut
  hasOriginal: boolean
  subject: Subject
}

const cuts: Record<Cut, Words> = {
  original: ['Original', '原圖', '元の画像'],
  portrait: ['Person', '人像', '人物'],
  object: ['Object', '物品', 'モノ'],
  oval: ['Oval', '橢圓', '楕円'],
  square: ['Rounded', '圓角', '角丸'],
}

export function CutoutDialog({
  value,
  save,
  close,
  saved,
}: {
  saved?: boolean
  value: PhotoCut
  save: (next: PhotoCut) => void
  close: () => void
}) {
  const { t } = useLocale()
  const { photo } = value
  const [mode, setMode] = useState<Cut>(value.mode)
  const [tool, setTool] = useState<'erase' | 'restore'>('erase')
  const [size, setSize] = useState(7)
  const [error, setError] = useState<'empty' | 'auto'>()
  const [canUndo, setCanUndo] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const previous = useRef<{ id: number; x: number; y: number } | null>(null)
  const history = useRef<{ alpha: Uint8Array; mode: Cut }[]>([])
  const attach = useCallback(
    (node: HTMLCanvasElement | null) => {
      canvas.current = node
      node?.getContext('2d')?.drawImage(value.cut, 0, 0)
    },
    [value]
  )

  function remember() {
    const { data } = pixels(canvas.current!)
    const alpha = new Uint8Array(data.length / 4)
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
    history.current.push({ alpha, mode })
    if (history.current.length > 10) history.current.shift()
    setCanUndo(true)
    setError(undefined)
  }
  function undo() {
    const last = history.current.pop()
    if (!last) return
    const image = pixels(photo)
    for (let i = 0; i < last.alpha.length; i++) image.data[i * 4 + 3] = last.alpha[i]
    canvas.current?.getContext('2d')?.putImageData(image, 0, 0)
    setMode(last.mode)
    setCanUndo(history.current.length > 0)
    setError(undefined)
  }
  function change(next: Cut) {
    const result = cutout(photo, next)
    if (!result) {
      setError('auto')
      return
    }
    remember()
    const ctx = canvas.current!.getContext('2d')!
    ctx.clearRect(0, 0, photo.width, photo.height)
    ctx.drawImage(result, 0, 0)
    result.width = 0
    setMode(next)
  }
  function stroke(event: PointerEvent<HTMLCanvasElement>) {
    const node = event.currentTarget
    const rect = node.getBoundingClientRect()
    const x = ((event.clientX - rect.left) * node.width) / rect.width
    const y = ((event.clientY - rect.top) * node.height) / rect.height
    const last = previous.current
    if (event.type === 'pointerdown') {
      if (last || event.button !== 0) return
      node.setPointerCapture(event.pointerId)
      remember()
    } else if (!last || last.id !== event.pointerId) return
    const radius = (Math.max(photo.width, photo.height) * size) / 200
    const steps = last ? Math.ceil(Math.hypot(x - last.x, y - last.y) / (radius * 0.45)) : 1
    const ctx = node.getContext('2d')!
    ctx.save()
    ctx.beginPath()
    for (let i = 1; i <= steps; i++) {
      const cx = last ? last.x + ((x - last.x) * i) / steps : x
      const cy = last ? last.y + ((y - last.y) * i) / steps : y
      ctx.moveTo(cx + radius, cy)
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    }
    ctx.clip()
    ctx.clearRect(0, 0, photo.width, photo.height)
    if (tool === 'restore') ctx.drawImage(photo, 0, 0)
    ctx.restore()
    previous.current = { id: event.pointerId, x, y }
  }
  function apply() {
    const cut = surface(photo.width, photo.height)
    cut.drawImage(canvas.current!, 0, 0)
    try {
      save({ ...value, cut: cut.canvas, mode, subject: asSubject(cut.canvas) })
    } catch {
      setError('empty')
    }
  }

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) close()
      }}
    >
      <DialogContent className="cutout-dialog">
        <DialogTitle className="heading text-2xl">{t('Adjust cutout', '調整去背', '切り抜きを調整')}</DialogTitle>
        <DialogDescription className="text-base">
          {saved
            ? t(
                'You can restore up to the cutout saved in your album. The original photo stays out of the album.',
                '只能還原到相簿儲存的去背範圍。相簿裡沒有原始照片。',
                '保存した切り抜きの範囲まで復元できます。元の写真はアルバムに保存されません。'
              )
            : t(
                'Pick a shape or brush over the photo to erase or restore.',
                '挑選形狀，或在照片上塗抹來擦除或還原。',
                '形を選ぶか、写真をなぞって消したり戻したりできます。'
              )}
        </DialogDescription>
        <div className="choice-pills">
          {(Object.keys(cuts) as Cut[])
            .filter(id => id !== 'original' || value.hasOriginal)
            .map(id => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => change(id)}>
                {t(...cuts[id])}
              </button>
            ))}
        </div>
        <div className="cutout-canvas">
          <canvas
            ref={attach}
            width={photo.width}
            height={photo.height}
            aria-label={t('Your cutout', '你的去背照片', '切り抜き画像')}
            onPointerDown={stroke}
            onPointerMove={stroke}
            onLostPointerCapture={() => {
              previous.current = null
            }}
          />
        </div>
        <div className="choice-pills">
          <button type="button" aria-pressed={tool === 'erase'} onClick={() => setTool('erase')}>
            <Icon name="eraser" size={18} />
            {t('Erase', '擦除', '消す')}
          </button>
          <button type="button" aria-pressed={tool === 'restore'} onClick={() => setTool('restore')}>
            <Icon name="edit" size={18} />
            {t('Restore', '還原', '戻す')}
          </button>
          <button type="button" disabled={!canUndo} className="disabled:opacity-50" onClick={undo}>
            <Icon name="retry" size={18} />
            {t('Undo', '復原', '取り消す')}
          </button>
        </div>
        <label className="flex gap-3 min-h-11 items-center font-bold justify-center">
          {t('Brush size', '筆刷大小', '太さ')}
          <input type="range" min="1" max="22" value={size} onChange={e => setSize(e.target.valueAsNumber)} />
          <span style={{ height: size + 6, width: size + 6 }} className="bg-primary rounded-full" />
        </label>
        {error && (
          <p role="alert" className="text-destructive">
            {error === 'empty'
              ? t('Restore some of your photo first.', '請先還原部分照片。', '写真の一部を戻してください。')
              : t(
                  'Try a different shape or restore the edges.',
                  '試試其他形狀，或用還原補上邊緣。',
                  '別の形にするか、縁を戻してください。'
                )}
          </p>
        )}
        <button type="button" className="action" onClick={apply}>
          {t('Use cutout', '套用去背', 'この切り抜きを使う')}
        </button>
      </DialogContent>
    </Dialog>
  )
}
