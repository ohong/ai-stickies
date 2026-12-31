'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { liffUrl } from '@/src/lib/line-liff'
import { LineSheetLimit, prepareLineSheet, type Transfer } from '@/src/lib/studio/line-sheet'

type Props = {
  count?: number
  getImages: (start: number) => Promise<Blob[]>
}

export function LineSheet({ count = 8, getImages }: Props) {
  const { t } = useLocale()
  const [start, setStart] = useState(0)
  const [links, setLinks] = useState<Record<number, Transfer>>({})
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<'limit' | 'failed'>()
  const link = links[start]

  const reset = useCallback(() => {
    setLinks(previous => {
      const next = { ...previous }
      delete next[start]
      return next
    })
  }, [start])

  useEffect(() => {
    if (!link) return
    const timer = setTimeout(reset, link.expiresAt - Date.now())
    return () => clearTimeout(timer)
  }, [reset, link])

  if (!liffUrl || ![8, 10, 24].includes(count)) return null
  async function prepare() {
    if (busy || link) return
    setBusy(true)
    setFailed(undefined)
    try {
      const result = await prepareLineSheet(await getImages(start))
      setLinks(previous => ({ ...previous, [start]: result }))
    } catch (error) {
      setFailed(error instanceof LineSheetLimit ? 'limit' : 'failed')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="action share-action">
          {t('Open 8 images in LINE', '在 LINE 開啟 8 張圖片', 'LINEで画像8枚を開く', 'เปิด 8 รูปใน LINE')}
        </button>
      </DialogTrigger>
      <DialogContent onKeyDown={event => event.stopPropagation()}>
        <DialogTitle className="heading mr-8 text-2xl">
          {t('Move images to LINE', '將圖片移至 LINE', 'LINEに画像を転送', 'โอนรูปไปยัง LINE')}
        </DialogTitle>
        <DialogDescription className="text-base">
          {t('Upload 8 still images, then save them in the AI Stickies album inside LINE. Anyone with the link can open them once within 15 minutes.',
            '上傳 8 張靜態圖片，再存到 LINE 內的 AI Stickies 相簿。任何取得連結的人都能在 15 分鐘內開啟一次。',
            '静止画8枚をアップロードし、LINE内のAI Stickiesアルバムに保存します。リンクを知る人は15分以内に一度だけ開けます。',
            'อัปโหลดภาพนิ่ง 8 รูปแล้วบันทึกในอัลบั้ม AI Stickies ใน LINE ผู้ที่มีลิงก์เปิดได้ครั้งเดียวภายใน 15 นาที')}
        </DialogDescription>
        {count > 8 && <label className="grid gap-2">
          {t('Choose images', '選擇圖片', '画像を選択', 'เลือกรูป')}
          <select className="rounded-xl border bg-white p-3" disabled={busy} value={start}
            onChange={event => { setStart(Number(event.target.value)); setFailed(undefined) }}>
            {Array.from({ length: Math.ceil(count / 8) }, (_, i) => {
              const index = Math.min(i * 8, count - 8)
              return <option key={index} value={index}>{index + 1}–{index + 8}</option>
            })}
          </select>
        </label>}
        {link ? <>
          <a className="action share-action" href={liffUrl + '?pickup=' + link.code} rel="noreferrer">
            {t('Open LINE', '開啟 LINE', 'LINEを開く', 'เปิด LINE')}
          </a>
          <button className="text-link" type="button" onClick={reset}>
            {t('Already used? Prepare again', '已使用？重新準備', '使用済みの場合は再準備', 'ใช้ลิงก์แล้วใช่ไหม เตรียมใหม่')}
          </button>
        </> : <button type="button" className="action share-action" disabled={busy} onClick={prepare}>
          {busy ? t('Preparing…', '準備中…', '準備中…', 'กำลังเตรียม…')
            : t('Upload 8 images', '上傳 8 張圖片', '画像8枚をアップロード', 'อัปโหลด 8 รูป')}
        </button>}
        {failed && <p role="alert">
          {failed === 'limit'
            ? t('Wait 10 seconds before uploading another set.', '請等 10 秒再上傳下一組。', '次のセットは10秒後にアップロードしてください。', 'รอ 10 วินาทีก่อนอัปโหลดชุดถัดไป')
            : t('Transfer failed. Wait a moment and try uploading again.', '傳送失敗，請稍後再上傳。',
            '転送できませんでした。少し待って再度アップロードしてください。', 'โอนไม่สำเร็จ รอสักครู่แล้วอัปโหลดอีกครั้ง')}
        </p>}
      </DialogContent>
    </Dialog>
  )
}

export function PaidLineSheet({ stickers }: { stickers: { imageUrl: string; sequenceNumber: number }[] }) {
  if (!liffUrl) return null
  const sorted = [...stickers].sort((a, b) => a.sequenceNumber - b.sequenceNumber)
  async function getImages(start: number) {
    const files = []
    for (const sticker of sorted.slice(start, start + 8)) {
      const image = await fetch(sticker.imageUrl, { signal: AbortSignal.timeout(15_000) })
      if (!image.ok) throw new Error('Image unavailable')
      files.push(await image.blob())
    }
    return files
  }
  return <LineSheet key={JSON.stringify(sorted.map(item => item.imageUrl))} count={sorted.length} getImages={getImages} />
}
