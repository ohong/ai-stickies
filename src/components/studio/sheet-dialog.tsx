'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { download } from '@/src/lib/studio/canvas'
import type { SavedSticker } from '@/src/lib/studio/collection'
import { printSheet, homeImage, backgrounds, type HomeSize, type Paper } from '@/src/lib/studio/sheets'
import { useFileUrl } from './share-file'

export function SheetDialog({ items, home, close }: { items: SavedSticker[]; home: boolean; close: () => void }) {
  const { t } = useLocale()
  const [color, setColor] = useState<string>(backgrounds[0])
  const [size, setSize] = useState<HomeSize>('wallpaper')
  const [repeat, setRepeat] = useState(false)
  const [paper, setPaper] = useState<Paper>('a4')
  const [guides, setGuides] = useState(true)
  const [copies, setCopies] = useState(1)
  const [loaded, setLoaded] = useState('')
  const [output, setOutput] = useState<{ key: string; blob?: Blob }>()
  const key = [home, size, color, repeat, paper, guides, copies, ...items.map(item => item.id)].join('/')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const timer = window.setTimeout(async () => {
      try {
        const blob = home
          ? await homeImage(items, size, color, repeat, signal)
          : await printSheet(Array.from({ length: copies }, () => items).flat(), paper, guides, signal)
        if (!signal.aborted) setOutput({ key, blob })
      } catch {
        if (!signal.aborted) setOutput({ key })
      }
    }, 100)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [key, home, size, color, repeat, paper, guides, copies, items])
  const ready = output?.key === key
  const file = ready ? output.blob : undefined
  const src = useFileUrl(file)
  const colors = [
    t('Vanilla', '香草', 'バニラ'),
    t('Rose', '玫瑰', 'ローズ'),
    t('Mint', '薄荷', 'ミント'),
    t('Lilac', '丁香', 'ライラック'),
    t('Night', '夜空', '夜空'),
  ]
  const title = home ? t('Home screen', '主畫面', 'ホーム画面') : t('Print stickers', '列印貼紙', 'シールを印刷')
  return (
    <Dialog
      open
      onOpenChange={v => {
        if (!v) close()
      }}
    >
      <DialogContent className="album-sheet">
        <DialogTitle className="heading text-2xl">{title}</DialogTitle>
        <DialogDescription className="text-base">
          {home
            ? size !== 'wallpaper'
              ? t(
                  'Save to Photos. In your phone’s photo widget, choose this picture or an album containing it.',
                  '先存到相簿，再到手機的照片小工具選取這張圖，或包含它的相簿。',
                  '写真に保存して、端末の写真ウィジェットでこの画像か、画像を入れたアルバムを選んでください。'
                )
              : t(
                  'Save the image, then choose it as your wallpaper in your phone settings.',
                  '儲存後，請到手機設定將這張圖片設為桌布。',
                  '画像を保存してから、スマホの設定で壁紙にしてください。'
                )
            : t(
                'Use sticker paper and print at actual size. The PNG is 300 dpi.',
                '用貼紙紙張，以實際大小列印。PNG 解析度為 300 dpi。',
                'シール用紙に原寸で印刷してください。PNGは300 dpiです。'
              )}
        </DialogDescription>
        <div className="sheet-preview">
          {src ? (
            <Image unoptimized src={src} alt={title} width={300} height={480} />
          ) : ready ? (
            <p role="alert">{t('Try fewer stickers.', '請減少貼圖數量再試。', '枚数を減らしてお試しください。')}</p>
          ) : (
            <p role="status">{t('Preparing…', '製作中…', '準備中…')}</p>
          )}
        </div>
        {home ? (
          <>
            <div className="choice-pills" role="group" aria-label={t('Image shape', '圖片形狀', '画像の形')}>
              <button type="button" aria-pressed={size === 'wallpaper'} onClick={() => setSize('wallpaper')}>
                {t('Wallpaper', '桌布', '壁紙')}
              </button>
              <button type="button" aria-pressed={size === 'square'} onClick={() => setSize('square')}>
                {t('Square widget', '方形小工具', '正方形')}
              </button>
              <button type="button" aria-pressed={size === 'wide'} onClick={() => setSize('wide')}>
                {t('Wide widget', '橫式小工具', '横長')}
              </button>
            </div>
            <div className="wallpaper-colors">
              {backgrounds.map((value, i) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={value === color}
                  style={{ background: value }}
                  aria-label={colors[i]}
                  onClick={() => setColor(value)}
                />
              ))}
            </div>
            <div className="choice-pills">
              <button type="button" aria-pressed={!repeat} onClick={() => setRepeat(false)}>
                {t('Center', '置中', '中央')}
              </button>
              <button type="button" aria-pressed={repeat} onClick={() => setRepeat(true)}>
                {t('Pattern', '滿版', 'パターン')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="choice-pills">
              <button type="button" aria-pressed={paper === 'a4'} onClick={() => setPaper('a4')}>
                A4
              </button>
              <button type="button" aria-pressed={paper === 'postcard'} onClick={() => setPaper('postcard')}>
                4 × 6″
              </button>
              <button type="button" aria-pressed={guides} onClick={() => setGuides(!guides)}>
                {guides && <Icon name="check" size={16} />}
                {t('Cut lines', '裁切線', 'カット線')}
              </button>
            </div>
            {items.length <= 20 && (
              <label className="flex gap-4 justify-center items-center">
                {t('Copies per sheet', '每張紙的份數', '1枚あたりの部数')}
                <select
                  className="bg-white border rounded-xl px-3 min-h-11"
                  value={copies}
                  onChange={e => setCopies(Number(e.target.value))}
                >
                  {Array.from({ length: Math.floor(40 / items.length) }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        <div className="send-actions">
          {!home && (
            <button
              type="button"
              className="action"
              disabled={!src || loaded !== src}
              onClick={() => window.print()}
            >
              <Icon name="print" />
              {t('Print', '列印', '印刷')}
            </button>
          )}
          <button
            type="button"
            className={home ? 'action' : 'quiet-action'}
            disabled={!file}
            onClick={() => {
              if (file) download(file, 'AI-Stickies-' + (home ? size : paper) + '.png')
            }}
          >
            <Icon name="download" />
            {t('Save PNG', '儲存 PNG', 'PNGを保存')}
          </button>
        </div>
        {!home &&
          src &&
          createPortal(
            <div className="album-print">
              <style>{'@page { size: ' + (paper === 'a4' ? 'A4' : '4in 6in') + '; margin: 0; }'}</style>
              <Image
                alt=""
                width={2480}
                height={3508}
                src={src}
                unoptimized
                loading="eager"
                onLoad={() => setLoaded(src)}
              />
            </div>,
            document.body
          )}
      </DialogContent>
    </Dialog>
  )
}
