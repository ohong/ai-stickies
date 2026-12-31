'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { makeGift } from '@/src/lib/studio/gift'
import { useFileUrl } from './share-file'

type Item = { id: string; file: Blob } | { imageUrl: string }

export function PaidGiftButton({ stickers, animated }: { stickers: { imageUrl: string }[]; animated?: boolean }) {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="quiet-action" onClick={() => setOpen(true)}>
      <Icon name="mail" size={18} />
      {animated
        ? t('Gift still stickers', '贈送靜態貼圖', '静止画で贈る', 'ส่งสติกเกอร์ภาพนิ่งเป็นของขวัญ')
        : t('Make a gift', '製作禮物', 'ギフトを作る', 'ทำของขวัญ')}
    </button>
    {open && <GiftDialog items={stickers} close={() => setOpen(false)} />}
  </>
}

export function GiftDialog({ items, close }: { items: Item[]; close: () => void }) {
  const { t } = useLocale()
  const [to, setTo] = useState('')
  const [from, setFrom] = useState('')
  const [message, setMessage] = useState('')
  const albumIds = items.flatMap(item => 'file' in item ? [item.id] : []).join(',')
  const [preview, setPreview] = useState<{ albumIds: string; file: File }>()
  const card = preview?.albumIds === albumIds ? preview.file : undefined
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const src = useFileUrl(card)
  async function create() {
    setError(false)
    setBusy(true)
    try {
      const files = []
      for (const item of items) {
        if ('file' in item) files.push(item.file)
        else {
          const response = await fetch(item.imageUrl)
          if (!response.ok) throw new Error('Sticker unavailable')
          files.push(await response.blob())
        }
      }
      const note = { to: to.trim(), from: from.trim(), message: message.trim() }
      const title = note.to ? t('For ' + note.to, '給 ' + note.to, note.to + ' へ', 'ถึง ' + note.to)
        : t('Just for you', '送給你', 'あなたへ', 'สำหรับคุณ')
      const url = location.host + '/gift'
      const hint = t('Open this file at ', '在這裡開啟檔案 ', 'ファイルを開く ', 'เปิดไฟล์นี้ที่ ') + url
      setPreview({ albumIds, file: await makeGift(files, note, title, hint) })
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  async function share(file: File) {
    setBusy(true)
    setError(false)
    try {
      await navigator.share({ files: [file] })
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open onOpenChange={open => { if (!open) close() }}>
      <DialogContent>
        <DialogTitle className="heading mr-8 text-2xl">{t('A sticker gift', '貼圖禮物', 'スタンプの贈り物', 'ของขวัญสติกเกอร์')}</DialogTitle>
        <DialogDescription>
          {t(`This card includes ${items.length} stickers and your note. Anyone with the file can keep or forward it.`,
            `卡片包含 ${items.length} 張貼圖與留言。收到檔案的人都可以儲存或轉傳。`,
            `スタンプ${items.length}枚とメッセージが入ります。ファイルを受け取った人は保存や転送ができます。`,
            `การ์ดมีสติกเกอร์ ${items.length} รูปและข้อความของคุณ ทุกคนที่มีไฟล์สามารถเก็บหรือส่งต่อได้`)}
        </DialogDescription>
        {card ? <>
          {src && <Image src={src} alt={t('Gift preview', '禮物預覽', 'ギフトのプレビュー', 'ตัวอย่างของขวัญ')}
            unoptimized width={740} height={800} className="max-h-[36svh] w-full object-contain" />}
          <p>{t('Send the original PNG as a file. Sending as a photo can prevent opening it at /gift.',
            '請傳送原始 PNG 檔案。若以照片傳送，可能無法在 /gift 開啟。',
            '元のPNGをファイルとして送ってください。写真として送ると /gift で開けない場合があります。',
            'ส่ง PNG ต้นฉบับเป็นไฟล์ หากส่งเป็นรูปภาพอาจเปิดที่ /gift ไม่ได้')}</p>
          <div className="send-actions">
            {src && <a className="action" download={card.name} href={src}>{t('Save gift', '儲存禮物', 'ギフトを保存', 'บันทึกของขวัญ')}</a>}
            {navigator.canShare?.({ files: [card] }) &&
              <button type="button" className="quiet-action" disabled={busy} onClick={() => share(card)}>
                {t('Share file', '分享檔案', 'ファイルを共有', 'แชร์ไฟล์')}
              </button>}
            <button type="button" className="text-link" disabled={busy} onClick={() => { setPreview(undefined); setError(false) }}>
              {t('Edit note', '編輯留言', 'メッセージを編集', 'แก้ไขข้อความ')}
            </button>
          </div>
        </> : <form className="grid min-w-0 gap-4" onSubmit={e => { e.preventDefault(); void create() }}>
          <fieldset disabled={busy} className="grid min-w-0 gap-3">
            <legend className="mb-2">{t('Optional note', '留言（選填）', 'メッセージ（任意）', 'ข้อความ (ไม่บังคับ)')}</legend>
            <label>{t('To', '收件人', '宛名', 'ถึง')}
              <input value={to} onChange={e => setTo(e.target.value)} maxLength={32} className="w-full rounded-xl border bg-white p-3" />
            </label>
            <label>{t('Message', '留言', 'メッセージ', 'ข้อความ')}
              <textarea rows={3} value={message} onChange={e => setMessage(e.target.value)} maxLength={120} className="w-full rounded-xl border bg-white p-3" />
            </label>
            <label>{t('From', '寄件人', '差出人', 'จาก')}
              <input value={from} onChange={e => setFrom(e.target.value)} maxLength={32} className="w-full rounded-xl border bg-white p-3" />
            </label>
          </fieldset>
          <button type="submit" className="action" disabled={busy}>
            {busy ? t('Drawing…', '製作中…', '作成中…', 'กำลังสร้าง…') : t('Preview gift', '預覽禮物', 'ギフトを確認', 'ดูตัวอย่างของขวัญ')}
          </button>
        </form>}
        {error && <p role="alert">{card
          ? t('Couldn’t share. Save the file instead.', '分享失敗，請儲存檔案。', '共有できません。ファイルを保存してください。', 'แชร์ไม่สำเร็จ โปรดบันทึกไฟล์')
          : t('Couldn’t create this gift. Try fewer stickers.', '無法製作禮物，請減少貼圖數量。', '作成できません。枚数を減らしてください。', 'สร้างของขวัญไม่สำเร็จ ลองลดจำนวนสติกเกอร์')}</p>}
      </DialogContent>
    </Dialog>
  )
}
