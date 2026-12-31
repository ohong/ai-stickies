'use client'

import Image from 'next/image'
import Link from 'next/link'
import Script from 'next/script'
import { useEffect, useState } from 'react'
import { Header } from '@/app/components/layout/header'
import { Icon } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ShareFile, useFileUrl } from '@/src/components/studio/share-file'
import { LineSession, type Prepared } from '@/src/components/studio/line-picker'
import { liffId, liffUrl, type Picker } from '@/src/lib/line-liff'
import { splitLineSheet } from '@/src/lib/studio/line-sheet'
import { lineZip } from '@/src/lib/studio/line-export'
import { download } from '@/src/lib/studio/canvas'
import { getAlbum, changeStickers, collect, type SavedSticker } from '@/src/lib/studio/collection'
import '@/src/components/studio/editor.css'

type Incoming = Prepared & { file: Blob }
type Item = Pick<SavedSticker, 'file' | 'name' | 'favorite' | 'id'>

type Pickup = Prepared | { sheetUrl: string; expiresAt: number }

async function redeem(code: string): Promise<Pickup> {
  const result = await fetch('/api/line/liff', {
    method: 'POST',
    body: code,
    headers: { 'Content-Type': 'text/plain' },
    signal: AbortSignal.timeout(15_000),
  })
  if (!result.ok) throw new Error()
  const data: Pickup = await result.json()
  const url = 'sheetUrl' in data ? data.sheetUrl : data.message.originalContentUrl
  if (!Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now() || new URL(url).protocol !== 'https:') {
    throw new Error('Invalid download')
  }
  return data
}

function Thumbnail({ item }: { item: Item }) {
  const src = useFileUrl(item.file)
  return (
    src && (
      <Image
        src={src}
        alt=""
        width={370}
        height={320}
        unoptimized
        className="mx-auto max-h-[27dvh] object-contain"
      />
    )
  )
}

function SheetPreview({ files, onSaved, discard }: {
  files: Blob[]
  onSaved: () => void
  discard: () => void
}) {
  const { t } = useLocale()
  const [checked, setChecked] = useState(() => files.map(() => true))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const items = files.map((file, i) => ({
    id: String(i), file, favorite: false,
    name: t('Image ', '圖片 ', '画像 ', 'รูป ') + (i + 1),
  }))
  const selected = items.filter((_, i) => checked[i])
  const count = selected.length
  async function downloadSelection() {
    setBusy(true)
    try {
      const archive = await lineZip(selected.map(item => item.file), selected.map(item => 'image-' + item.id + '.png'))
      download(archive, 'AI-Stickies-images.zip')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!count || busy) return
    setBusy(true)
    setFailed(false)
    try {
      await collect(selected, 'LINE')
      onSaved()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }
  return (
    <section className="my-5 grid gap-4 rounded-2xl bg-[#fff1c9] p-4">
      <h2 className="heading text-2xl">{t('Choose images to keep', '選擇要儲存的圖片', '保存する画像を選択', 'เลือกรูปที่ต้องการเก็บ')}</h2>
      <p>{t('Save in this browser before leaving. This link only works once.',
        '離開前請存到此瀏覽器。這個連結只能使用一次。', '離れる前にこのブラウザに保存してください。リンクは一度しか使えません。',
        'บันทึกในเบราว์เซอร์นี้ก่อนออก ลิงก์ใช้ได้ครั้งเดียว')}</p>
      <div className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-4">
        {items.map((item, i) => (
          <label key={item.id} className="relative grid cursor-pointer content-center rounded-xl border-2 border-transparent bg-white px-1 pb-7 pt-1 has-checked:border-current">
            <Thumbnail item={item} />
            <span className="absolute inset-x-0 bottom-1 flex items-center justify-center">
              <input type="checkbox" className="size-5" disabled={busy} checked={checked[i]}
                onChange={() => setChecked(previous => previous.map((value, index) => index === i ? !value : value))} />
              <span className="sr-only">{item.name}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="send-actions">
        <button type="button" className="action" disabled={!count || busy} onClick={save}>
          {t(`Keep ${count} in album`, `收藏 ${count} 張到相簿`, `${count}枚をアルバムに保存`, `เก็บ ${count} รูปในอัลบั้ม`)}
        </button>
        <button type="button" className="quiet-action" disabled={busy} onClick={discard}>
          {t('Discard', '捨棄', '破棄', 'ทิ้ง')}
        </button>
      </div>
      {failed && <p role="alert">{t('Couldn’t save. Check browser storage and try again.',
        '無法儲存，請確認瀏覽器空間後重試。', '保存できません。空き容量を確認してもう一度お試しください。',
        'บันทึกไม่ได้ ตรวจสอบพื้นที่เก็บข้อมูลแล้วลองอีกครั้ง')}</p>}
      {failed && <button type="button" className="text-link" disabled={!count || busy} onClick={downloadSelection}>
        {t('Download selected images', '下載所選圖片', '選択した画像をダウンロード', 'ดาวน์โหลดรูปที่เลือก')}
      </button>}
    </section>
  )
}

let init: Promise<void> | undefined

export function Library() {
  const { t } = useLocale()
  const [items, setItems] = useState<SavedSticker[]>()
  const [favorites, setFavorites] = useState(false)
  const [selected, select] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [sheet, setSheet] = useState<Blob[]>()
  const [sheetSaved, setSheetSaved] = useState(false)
  const [incoming, setIncoming] = useState<Incoming>()
  const [pickup, setPickup] = useState<'loading' | 'error'>()
  const [unclaimed, setUnclaimed] = useState<string>()
  const [retry, setRetry] = useState<Pickup>()
  const [picker, setPicker] = useState<Picker>()
  const [fallback, setFallback] = useState<'browser' | 'device'>()
  const [saving, setSaving] = useState(false)
  const [kept, setKept] = useState(false)

  useEffect(() => {
    void getAlbum().then(setItems, () => setFailed(true))
  }, [])

  const unsaved = !!(sheet || retry || (incoming && !kept) || pickup === 'loading')
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  async function connect() {
    if (!liffId) return
    const sdk = (window as Window & { liff?: Picker }).liff
    let inLine = false
    try {
      if (!sdk) throw new Error()
      init ??= sdk.init({ liffId })
      await init
      inLine = sdk.isInClient()
      if (sdk.isLoggedIn() && sdk.isApiAvailable('shareTargetPicker')) setPicker(sdk)
      else setFallback(inLine ? 'device' : 'browser')
    } catch {
      setFallback('device')
    }
    const code = new URL(location.href).searchParams.get('pickup')
    if (!code) return
    // Let the SDK finish the LIFF redirect before changing any URL parameters.
    history.replaceState(history.state, '', '/line')
    if (!/^(?:set|liff)-[\w-]{27}$/.test(code)) return setPickup('error')
    // External browsers have a different album. Let the user choose where to redeem.
    if (!inLine) return setUnclaimed(code)
    await openTransfer(code)
  }

  async function openTransfer(input: string | Pickup) {
    setPickup('loading')
    setUnclaimed(undefined)
    setRetry(undefined)
    try {
      const data = typeof input === 'string' ? await redeem(input) : input
      if (data.expiresAt <= Date.now()) throw new Error()
      // A failed GET can reuse the short-lived URL. Never resubmit a spent pickup code.
      let file: Blob
      try {
        const image = await fetch('sheetUrl' in data ? data.sheetUrl : data.message.originalContentUrl, {
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30_000),
        })
        if (!image.ok) throw new Error()
        file = await image.blob()
        if (!file.size) throw new Error()
      } catch {
        if (data.expiresAt > Date.now()) {
          setRetry(data)
          setPickup(undefined)
          return
        }
        throw new Error()
      }
      if ('sheetUrl' in data) {
        setSheet(await splitLineSheet(file))
      } else {
        setIncoming({ ...data, file })
        select('incoming')
      }
      setPickup(undefined)
    } catch {
      setPickup('error')
    }
  }

  const imported = incoming && {
    id: 'incoming',
    file: incoming.file,
    favorite: false,
    name: t('Your image', '你的圖片', 'あなたの画像', 'รูปของคุณ'),
  }
  const active = selected === 'incoming' ? imported : items?.find(item => item.id === selected)
  const visible: Item[] = items?.filter(item => !favorites || item.favorite) ?? []
  if (imported && !kept && !favorites) visible.unshift(imported)

  async function keep(item: Item) {
    setSaving(true)
    try {
      if (item.id === 'incoming') {
        await collect([{ name: item.name, file: item.file }])
        setKept(true)
      } else {
        await changeStickers([item.id], { favorite: !item.favorite })
      }
      setItems(await getAlbum())
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const storageError = t(
    'Album unavailable. Save a copy to your phone.',
    '無法使用相簿，請先存到手機。',
    'アルバムが使えません。端末に保存してください。',
    'ใช้อัลบั้มไม่ได้ โปรดบันทึกรูปลงโทรศัพท์'
  )
  return (
    <LineSession value={{ picker, incoming, canLaunch: fallback === 'browser' }}>
      {liffId && (
        <Script src="https://static.line-scdn.net/liff/edge/2/sdk.js" onReady={() => { void connect() }} onError={() => { void connect() }} />
      )}
      {!unsaved && <Header />}
      <main id="main-content" className="mx-auto max-w-3xl px-4 py-6 text-lg">
        <h1 className="heading text-3xl">
          {t('My LINE images', '我的 LINE 圖片', 'LINE用の画像', 'รูปสำหรับ LINE ของฉัน')}
        </h1>
        <p className="mt-2">
          {t(
            'Choose an image to share. This album stays in this browser.',
            '選一張圖片分享。相簿只存在這個瀏覽器。',
            '送る画像を選んでください。アルバムはこのブラウザだけに保存されます。',
            'เลือกรูปที่จะแชร์ อัลบั้มนี้เก็บไว้ในเบราว์เซอร์นี้เท่านั้น'
          )}
        </p>
        {unclaimed && (
          <section className="my-4 grid gap-3 rounded-2xl bg-[#fff1c9] p-4">
            <p>{t('This link opens once. Choose where to open it.', '連結只能開啟一次。請選擇開啟位置。',
              '開けるのは一度だけです。開く場所を選んでください。', 'ลิงก์นี้เปิดได้ครั้งเดียว เลือกว่าจะเปิดที่ไหน')}</p>
            {liffUrl && <a className="action share-action" href={liffUrl + '?pickup=' + unclaimed} rel="noreferrer">
              {t('Open LINE', '開啟 LINE', 'LINEを開く', 'เปิด LINE')}
            </a>}
            <button type="button" className="quiet-action" onClick={() => openTransfer(unclaimed)}>
              {t('Open in this browser', '用此瀏覽器開啟', 'このブラウザで開く', 'เปิดในเบราว์เซอร์นี้')}
            </button>
          </section>
        )}
        {retry && (
          <div role="alert" className="my-4 grid gap-3">
            {t('Download interrupted. Retry before the link expires.', '下載中斷，請在連結到期前重試。',
              'ダウンロードが中断されました。期限内に再試行してください。', 'ดาวน์โหลดสะดุด ลองอีกครั้งก่อนลิงก์หมดอายุ')}
            <button type="button" className="action" onClick={() => openTransfer(retry)}>
              {t('Retry download', '重試下載', '再ダウンロード', 'ลองดาวน์โหลดอีกครั้ง')}
            </button>
          </div>
        )}
        {fallback && !unclaimed && (
          <p className="my-3" role="status">
            {fallback === 'browser'
              ? t(
                  'To open an image in LINE, select it and tap Prepare for LINE.',
                  '若要在 LINE 開啟，選一張圖片後點「準備傳到 LINE」。',
                  '画像を選び「LINEで送る準備」をタップするとLINEで開けます。',
                  'เลือกรูปแล้วแตะ “เตรียมส่งใน LINE” เพื่อเปิดรูปใน LINE'
                )
              : t(
                  'LINE’s chat picker is unavailable here. You can still save or share an image.',
                  '目前無法選擇 LINE 聊天室。你仍可儲存或分享圖片。',
                  'ここではLINEの送信先を選べません。画像の保存や共有はできます。',
                  'เลือกแชตใน LINE ที่นี่ไม่ได้ แต่คุณยังบันทึกหรือแชร์รูปได้'
                )}
          </p>
        )}
        {pickup === 'loading' && (
          <p role="status">{t('Opening image…', '開啟圖片中…', '画像を開いています…', 'กำลังเปิดรูป…')}</p>
        )}
        {pickup === 'error' && (
          <p role="alert">
            {t(
              'Link expired or unavailable. Prepare the image again in the original browser.',
              '連結已失效，請回原本的瀏覽器重新準備圖片。',
              'リンクを開けません。元のブラウザで再度準備してください。',
              'เปิดลิงก์ไม่ได้ โปรดเตรียมรูปอีกครั้งในเบราว์เซอร์เดิม'
            )}
          </p>
        )}
        {(retry || (incoming && !kept)) && (
          <button type="button" className="text-link my-2" onClick={() => { setIncoming(undefined); setRetry(undefined) }}>
            {t('Discard unsaved transfer', '捨棄尚未儲存的圖片', '未保存の画像を破棄', 'ทิ้งรูปที่ยังไม่ได้บันทึก')}
          </button>
        )}
        {sheet && <SheetPreview files={sheet} discard={() => setSheet(undefined)} onSaved={() => {
          setSheet(undefined)
          setSheetSaved(true)
          setFavorites(false)
          void getAlbum().then(saved => {
            setItems(saved)
            setFailed(false)
          }, () => setFailed(true))
        }} />}
        {sheetSaved && <p role="status" className="my-3">
          {t('Saved in this browser. Choose an image below to share or favorite.',
            '已存到此瀏覽器，選取下方圖片即可分享或加入最愛。',
            'このブラウザに保存しました。下の画像を選んで共有やお気に入り登録ができます。',
            'บันทึกในเบราว์เซอร์นี้แล้ว เลือกรูปด้านล่างเพื่อแชร์หรือเพิ่มในรายการโปรด')}
        </p>}
        {failed && <p role="alert">{storageError}</p>}
        <div className="my-5 flex flex-wrap gap-3">
          {[false, true].map(value => (
            <button
              key={String(value)}
              className={favorites === value ? 'action' : 'quiet-action'}
              aria-pressed={favorites === value}
              onClick={() => setFavorites(value)}
            >
              {value
                ? t('Favorites', '最愛', 'お気に入り', 'รายการโปรด')
                : t('Recently saved', '最近儲存', '最近保存した画像', 'บันทึกล่าสุด')}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {visible.map(item => (
            <button
              key={item.id}
              className="relative grid gap-2 rounded-2xl border border-black/15 bg-white p-3 shadow-sm hover:border-current"
              onClick={() => select(item.id)}
            >
              <Thumbnail item={item} />
              <span className="truncate font-bold">{item.name}</span>
              {item.favorite && (
                <span className="absolute right-2 top-2 rounded-full bg-white p-1 text-rose-700">
                  <Icon name="heart" size={20} />
                </span>
              )}
            </button>
          ))}
        </div>
        {!sheet && !pickup && !retry && !unclaimed && items && !visible.length && (
          <p className="mb-5">
            {favorites
              ? t(
                  'Open a saved image and tap Favorite.',
                  '開啟已儲存的圖片，點「加入最愛」。',
                  '保存した画像を開き、お気に入りに追加してください。',
                  'เปิดรูปที่บันทึกแล้วแตะเพิ่มในรายการโปรด'
                )
              : t(
                  'Make a sticker here and keep it in your album.',
                  '製作貼圖後，點「收藏到相簿」。',
                  'スタンプを作ってアルバムに保存しましょう。',
                  'สร้างสติกเกอร์แล้วเก็บไว้ในอัลบั้ม'
                )}
          </p>
        )}
        {!unsaved && <div className="my-6 flex flex-wrap items-center gap-5">
          <Link className="action" href="/create/instant">
            {t('Make a sticker', '製作貼圖', 'スタンプを作る', 'สร้างสติกเกอร์')}
          </Link>
          <Link href="/collection" className="text-link">
            {t('Manage album', '管理相簿', 'アルバムを管理', 'จัดการอัลบั้ม')}
          </Link>
        </div>}
      </main>
      {active && (
        <Dialog
          open
          onOpenChange={open => {
            if (!open) select(undefined)
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto text-center">
            <DialogTitle className="heading mx-6 break-words text-2xl">{active.name}</DialogTitle>
            <DialogDescription className="sr-only">
              {t('Share or save this image', '分享或儲存圖片', '画像を共有・保存', 'แชร์หรือบันทึกรูปนี้')}
            </DialogDescription>
            <Thumbnail item={active} />
            <ShareFile key={active.id} image={active.file} name={active.name} />
            <button
              className="quiet-action"
              disabled={saving || (active.id === 'incoming' && kept)}
              onClick={() => keep(active)}
            >
              {active.id === 'incoming'
                ? kept
                  ? t('Saved', '已儲存', '保存しました', 'บันทึกแล้ว')
                  : t('Keep in album', '收藏到相簿', 'アルバムに保存', 'เก็บในอัลบั้ม')
                : active.favorite
                  ? t('Remove favorite', '取消最愛', 'お気に入りから削除', 'ลบออกจากรายการโปรด')
                  : t('Favorite', '加入最愛', 'お気に入りに追加', 'เพิ่มในรายการโปรด')}
            </button>
            {failed && <p role="alert">{storageError}</p>}
          </DialogContent>
        </Dialog>
      )}
    </LineSession>
  )
}
