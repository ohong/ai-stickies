'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { Mascot } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'
import { ShareFile, useFileUrl } from '@/src/components/studio/share-file'
import { collect } from '@/src/lib/studio/collection'
import { creatorSet, lineZip } from '@/src/lib/studio/line-export'
import { getStickerFilename, isLineCount } from '@/src/constants/line-specs'
import { download } from '@/src/lib/studio/canvas'
import { openGift } from '@/src/lib/studio/gift'

type Gift = Awaited<ReturnType<typeof openGift>>

function Thumbnail({ file }: { file: Blob }) {
  const src = useFileUrl(file)
  return src && <Image unoptimized src={src} width={370} height={320} alt="" />
}

function Card({ gift }: { gift: Gift }) {
  const { t } = useLocale()
  const { to, from, message, files } = gift
  const [selected, select] = useState(0)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const line = isLineCount(files.length)
  const title = from ? t('From ' + from, '來自 ' + from, from + ' より', 'จาก ' + from)
    : t('A sticker gift', '貼圖禮物', 'スタンプの贈り物', 'ของขวัญสติกเกอร์')
  const name = (i: number) => t('Sticker ', '貼圖 ', 'スタンプ ', 'สติกเกอร์ ') + (i + 1)
  async function save(album: boolean) {
    setFailed(false)
    setBusy(true)
    try {
      if (album) {
        await collect(files.map((file, i) => ({ file, name: name(i) })), title)
        setSaved(true)
      } else {
        const zip = line ? await creatorSet(files) : await lineZip(files, files.map((_, i) => getStickerFilename(i)))
        download(zip, 'AI-Stickies-gift.zip')
      }
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return <>
    <div className="grid justify-items-center gap-3 rounded-3xl bg-[#ffe7ab] px-6 py-5 wrap-anywhere">
      <Mascot pose="letter" size={76} />
      <h1 className="text-3xl">{to ? t('For ' + to, '給 ' + to, to + ' へ', 'ถึง ' + to) :
        t('Just for you', '送給你', 'あなたへ', 'สำหรับคุณ')}</h1>
      {message && <p className="whitespace-pre-wrap text-xl">{message}</p>}
      {from && <p className="font-bold">{title}</p>}
    </div>
    <div className="send-actions">
      {saved ? <Link href="/collection" className="text-link">{t('Open album', '打開相簿', 'アルバムを見る', 'เปิดอัลบั้ม')}</Link> :
        <button type="button" className="action" disabled={busy} onClick={() => save(true)}>
          {t('Keep in album', '收藏到相簿', 'アルバムに保存', 'เก็บในอัลบั้ม')}
        </button>}
      <button type="button" className="quiet-action" disabled={busy} onClick={() => save(false)}>
        {line ? 'LINE ZIP' : t('Download ZIP', '下載 ZIP', 'ZIPを保存', 'ดาวน์โหลด ZIP')}
      </button>
    </div>
    {failed && <p role="alert">{t('Couldn’t save the set. Try saving individual stickers.', '無法儲存整組，請逐張儲存。',
      'セットを保存できません。1枚ずつ保存してください。', 'บันทึกชุดไม่ได้ ลองบันทึกทีละรูป')}</p>}
    <div className="flex flex-wrap justify-center gap-2">
      {files.map((file, i) => <button type="button" key={i} onClick={() => select(i)}
        className="w-[min(22%,145px)] rounded-xl border-2 border-transparent p-1 hover:bg-white aria-pressed:border-current aria-pressed:bg-amber-100"
        aria-label={name(i)} aria-pressed={selected === i}>
        <Thumbnail file={file} />
      </button>)}
    </div>
    <ShareFile key={selected} image={files[selected]} name={name(selected)} />
  </>
}

export function GiftReader() {
  const { t } = useLocale()
  const [gift, setGift] = useState<Gift>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function open(file: File) {
    setBusy(true)
    setFailed(false)
    setGift(undefined)
    try {
      setGift(await openGift(file))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return <>
    {gift ? <Card gift={gift} /> : <>
      <Mascot pose="letter" />
      <h1 className="text-4xl">{t('Open a gift', '開啟禮物', 'ギフトを開く', 'เปิดของขวัญ')}</h1>
      <p>{t('Choose the original AI Stickies gift PNG. It opens here on your device.',
        '選取原始 AI Stickies 禮物 PNG 檔案。檔案只會在這台裝置開啟。',
        'AI StickiesのギフトPNGを選んでください。この端末内で開きます。',
        'เลือกไฟล์ PNG ของขวัญ AI Stickies ต้นฉบับ ไฟล์จะเปิดบนอุปกรณ์นี้')}</p>
    </>}
    <label className="quiet-action mx-auto cursor-pointer focus-within:ring-2">
      {gift ? t('Open another gift', '開啟其他禮物', '別のギフトを開く', 'เปิดของขวัญอื่น')
        : t('Choose gift file', '選取禮物檔案', 'ギフトファイルを選択', 'เลือกไฟล์ของขวัญ')}
      <input type="file" accept="image/png,.png" disabled={busy} className="sr-only" onChange={e => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) void open(file)
      }} />
    </label>
    {busy && <p role="status">{t('Opening…', '開啟中…', '開いています…', 'กำลังเปิด…')}</p>}
    {failed && <p role="alert">{t('Couldn’t open this gift. Ask the sender for the original PNG as a file.',
      '無法開啟禮物。請對方以檔案傳送原始 PNG。', '開けませんでした。元のPNGをファイルとして送ってもらってください。',
      'เปิดไม่ได้ โปรดขอให้ผู้ส่งส่ง PNG ต้นฉบับเป็นไฟล์')}</p>}
    <Link className="text-link mx-auto" href="/collection">
      {t('Make a gift from my album', '用相簿製作禮物', 'アルバムからギフトを作る', 'ทำของขวัญจากอัลบั้ม')}
    </Link>
  </>
}
