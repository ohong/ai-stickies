'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useAvailability } from '@/app/components/availability'
import { useLocale } from '@/app/components/locale-provider'
import { Header } from '@/app/components/layout/header'
import { Icon, Mascot } from '@/app/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ShareFile, useFileUrl } from '@/src/components/studio/share-file'
import { GiftDialog } from '@/src/components/studio/gift'
import { SheetDialog } from '@/src/components/studio/sheet-dialog'
import { CreatorHelp } from '@/src/components/studio/replies'
import { getAlbum, changeStickers, type SavedSticker } from '@/src/lib/studio/collection'
import { creatorSet } from '@/src/lib/studio/line-export'
import { download } from '@/src/lib/studio/canvas'
import { isLineCount, LINE_SPECS } from '@/src/constants/line-specs'
import '@/src/components/studio/editor.css'
import './album.css'

type View = 'gift' | 'open' | 'move' | 'delete' | 'print' | 'wallpaper' | 'line'
type Action = Parameters<typeof changeStickers>[1]

function Sticker({ item, large }: { item: SavedSticker; large?: boolean }) {
  const src = useFileUrl(item.file)
  return src ? (
    <Image
      src={src}
      alt={large ? item.name : ''}
      width={370}
      height={320}
      unoptimized
      className={large ? 'big-sticker' : 'album-image'}
    />
  ) : (
    <span className="album-loading" />
  )
}

function LineSet({ items, close }: { items: SavedSticker[]; close: () => void }) {
  const { t } = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function exportSet() {
    setBusy(true)
    setError(false)
    try {
      const blob = await creatorSet(items.map(item => item.file))
      download(blob, 'AI-Stickies-LINE-' + items.length + '.zip')
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent>
        <DialogTitle className="heading text-2xl">LINE Creators Market</DialogTitle>
        <DialogDescription className="text-base">
          {t(
            'The first sticker becomes your cover and chat icon. Select stickers in the order you want them.',
            '第一張貼圖會成為封面和聊天室標籤圖。請依想要的順序選取貼圖。',
            '最初の1枚がメイン画像とトークルームタブ画像になります。並べたい順番に選んでください。'
          )}
        </DialogDescription>
        <div className="grid grid-cols-4 gap-2">
          {items.map(item => (
            <Sticker key={item.id} item={item} />
          ))}
        </div>
        <button type="button" className="action" onClick={exportSet} disabled={busy}>
          <Icon name="download" />
          {busy ? t('Packing…', '打包中…', '準備中…') : t('Download LINE ZIP', '下載 LINE ZIP', 'LINE用ZIPを保存')}
        </button>
        <details className="album-install">
          <summary>
            {t(
              'Open AI Stickies from your home screen',
              '把 AI Stickies 加到主畫面',
              'ホーム画面からAI Stickiesを開く'
            )}
          </summary>
          <p>
            {t(
              'On iPhone, open Safari and tap Share, then Add to Home Screen. On Android, open the browser menu and choose Install app or Add to Home screen.',
              'iPhone 請用 Safari 開啟，點「分享」再點「加入主畫面」。Android 請開啟瀏覽器選單，選擇「安裝應用程式」或「加到主畫面」。',
              'iPhoneはSafariの共有から「ホーム画面に追加」を選びます。Androidはブラウザのメニューで「アプリをインストール」または「ホーム画面に追加」を選んでください。'
            )}
          </p>
          <p>
            {t(
              'The installed app can have its own album. Download any stickers you want to bring with you first.',
              '主畫面上的 App 可能有獨立相簿，請先下載想保留的貼圖。',
              'ホーム画面から開くと別のアルバムになることがあります。使いたいスタンプは先にダウンロードしてください。'
            )}
          </p>
        </details>
        {error && (
          <p role="alert">
            {t(
              'Couldn’t make this ZIP. Reselect your stickers and try again.',
              '無法打包，請重新選取貼圖再試。',
              '作成できませんでした。選び直してもう一度お試しください。'
            )}
          </p>
        )}
        <CreatorHelp />
      </DialogContent>
    </Dialog>
  )
}

function Organize({
  items,
  folders,
  remove,
  change,
  close,
}: {
  items: SavedSticker[]
  folders: string[]
  remove: boolean
  change: (action: Action) => void
  close: () => void
}) {
  const { t } = useLocale()
  const [name, setName] = useState('')
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) close()
      }}
    >
      <DialogContent>
        <DialogTitle className="heading text-2xl">
          {remove
            ? t('Delete from album?', '從相簿刪除？', 'アルバムから削除しますか？')
            : t('Move to a folder', '移至資料夾', 'フォルダに移動')}
        </DialogTitle>
        <DialogDescription className="text-base">
          {remove
            ? t(
                'This permanently deletes the selected copies from this browser. Your purchased packs are unchanged.',
                '將永久刪除此瀏覽器中選取的副本，已購買的貼圖組不受影響。',
                '選んだコピーをこのブラウザから完全に削除します。購入したセットは残ります。'
              )
            : t(
                'Choose a folder or name a new one.',
                '選擇資料夾或輸入新名稱。',
                '移動先を選ぶか、新しいフォルダ名を入力してください。'
              )}
        </DialogDescription>
        <div className="grid grid-cols-4 gap-2">
          {items.slice(0, 4).map(item => (
            <Sticker key={item.id} item={item} />
          ))}
        </div>
        {remove ? (
          <div className="send-actions">
            <button className="quiet-action" type="button" onClick={close}>
              {t('Cancel', '取消', 'キャンセル')}
            </button>
            <button className="action" type="button" onClick={() => change('delete')}>
              {t('Delete ' + items.length, '刪除 ' + items.length + ' 張', items.length + '枚を削除', `ลบ ${items.length} รูป`)}
            </button>
          </div>
        ) : (
          <>
            <form
              className="flex gap-2"
              onSubmit={e => {
                e.preventDefault()
                if (name.trim()) change({ folder: name.trim() })
              }}
            >
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                className="studio-field"
                maxLength={32}
                placeholder={t('New folder name', '新資料夾名稱', '新しいフォルダ名')}
                required
              />
              <button type="submit" disabled={!name.trim()} className="action shrink-0">
                {t('Move', '移動', '移動')}
              </button>
            </form>
            <div className="choice-pills">
              {folders.map(folder => (
                <button className="break-all" key={folder} type="button" onClick={() => change({ folder })}>
                  <Icon name="folder" size={18} />
                  {folder}
                </button>
              ))}
              {items.some(item => item.folder) && (
                <button type="button" onClick={() => change({ folder: '' })}>
                  {t('Remove from folder', '移出資料夾', 'フォルダから出す')}
                </button>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Actions({ setView }: { setView: (view: View) => void }) {
  const { t } = useLocale()
  return (
    <div className="album-actions">
      <button type="button" onClick={() => setView('gift')}>
        <Icon name="mail" size={18} />
        {t('Gift', '送禮', 'ギフト', 'ของขวัญ')}
      </button>
      <button type="button" onClick={() => setView('print')}>
        <Icon name="print" size={18} />
        {t('Print', '列印', '印刷')}
      </button>
      <button type="button" onClick={() => setView('wallpaper')}>
        <Icon name="photo" size={18} />
        {t('Wallpaper', '桌布', '壁紙')}
      </button>
      <button type="button" onClick={() => setView('move')}>
        <Icon name="folder" size={18} />
        {t('Move', '移動', '移動')}
      </button>
      <button type="button" onClick={() => setView('delete')}>
        <Icon name="trash" size={18} />
        {t('Delete', '刪除', '削除')}
      </button>
    </div>
  )
}

export default function Collection() {
  const { library } = useAvailability()
  const { t } = useLocale()
  const [items, setItems] = useState<SavedSticker[]>()
  const [query, setQuery] = useState('')
  const [folder, setFolder] = useState('')
  const [favorite, setFavorite] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [view, setView] = useState<View>()
  const [error, setError] = useState(false)
  const [rename, setRename] = useState<string>()
  const refresh = useCallback(async () => {
    try {
      const records = await getAlbum()
      setItems(previous => {
        // Album edits change metadata only. Keep prepared LINE transfers attached to their file.
        const files = new Map(previous?.map(item => [item.id, item.file] as const))
        return records.map(item => ({ ...item, file: files.get(item.id) ?? item.file }))
      })
      setError(false)
      setFolder(old => (records.some(item => item.folder === old) ? old : ''))
      setSelected(old => old.filter(id => records.some(item => item.id === id)))
    } catch {
      setError(true)
    }
  }, [])
  useEffect(() => {
    const frame = requestAnimationFrame(refresh)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])
  const folders = Array.from(new Set(items?.map(item => item.folder).filter(Boolean)))
  const visible = (items ?? []).filter(
    item =>
      (!favorite || item.favorite) &&
      (!folder || item.folder === folder) &&
      (item.name + ' ' + item.folder + ' ' + (item.design?.note ?? ''))
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase())
  )
  const chosen = useMemo(() => selected.flatMap(id => items?.find(item => item.id === id) ?? []), [items, selected])
  const count = chosen.length
  const first = chosen[0]
  const max = LINE_SPECS.pack.maxStickers
  const close = () => {
    setView(undefined)
    setRename(undefined)
  }
  async function change(action: Action, ids = selected) {
    try {
      await changeStickers(ids, action)
      if (action === 'delete' || 'folder' in action) {
        setSelecting(false)
        setSelected([])
        if (action !== 'delete') {
          setFolder(action.folder ?? '')
          setFavorite(false)
          setQuery('')
        }
        close()
      }
      if (action !== 'delete' && 'name' in action) setRename(undefined)
      await refresh()
    } catch {
      close()
      setError(true)
    }
  }
  function choose(id: string) {
    if (!selecting) {
      setSelected([id])
      setView('open')
      return
    }
    if (selected.includes(id)) setSelected(selected.filter(value => value !== id))
    else if (count < max) setSelected([...selected, id])
  }
  const line = isLineCount(count)
  return (
    <>
      <Header />
      <main id="main-content" className="album-page">
        <h1>{t('My album', '我的相簿', 'マイアルバム')}</h1>
        <p className="album-info">
          {t(
            'Saved only in this browser. Download favorites before clearing your browser data.',
            '僅存在此瀏覽器，清除瀏覽資料前請先下載喜歡的貼圖。',
            'このブラウザだけに保存されます。データを消す前にお気に入りをダウンロードしてください。'
          )}
        </p>
        <div className="editor-tools">
          <Link className="text-link" href="/create/instant">
            <Icon name="plus" size={18} />
            {t('Make stickers', '製作貼圖', 'スタンプを作る')}
          </Link>
          <Link className="studio-tool" href="/gift">
            <Icon name="mail" size={18} />
            {t('Open a gift', '開啟禮物', 'ギフトを開く', 'เปิดของขวัญ')}
          </Link>
          {library && <Link className="studio-tool" href="/history">
            <Icon name="album" size={18} />
            {t('AI packs & purchases', 'AI 貼圖組與購買紀錄', 'AIセットと購入履歴')}
          </Link>}
        </div>
        {error && (
          <p role="alert">
            {t(
              'Can’t access this browser’s album. Check storage and try again.',
              '無法存取相簿，請確認瀏覽器有足夠的儲存空間。',
              'アルバムを開けません。ブラウザの空き容量をご確認ください。'
            )}{' '}
            <button type="button" className="text-link" onClick={refresh}>
              {t('Try again', '再試一次', '再試行')}
            </button>
          </p>
        )}
        {!items ? (
          !error && <p role="status">{t('Loading…', '載入中…', '読み込み中…')}</p>
        ) : !items.length ? (
          <div className="mt-10">
            <Mascot pose="heart" size={145} />
            <h2 className="heading text-2xl mt-5">
              {t('Keep your first sticker', '收藏第一張貼圖', '最初の1枚を保存しよう')}
            </h2>
            <p className="album-info">
              {t(
                'Choose “Keep in album” under any design to print, remix or make a LINE set here.',
                '在貼圖下方點「收藏到相簿」，就能在這裡列印、改圖或製作 LINE 貼圖組。',
                'スタンプの下の「アルバムに保存」を押すと、ここで印刷・アレンジ・LINE用のセット作成ができます。'
              )}
            </p>
            <Link className="action mt-5" href="/create/styles?example=garden">
              {t('Try a sample', '試試範例', 'サンプルで試す')}
            </Link>
          </div>
        ) : (
          <>
            <div className="album-folders">
              <button
                aria-pressed={!folder && !favorite}
                onClick={() => {
                  setFavorite(false)
                  setFolder('')
                }}
              >
                <span>
                  <Sticker item={items[0]} />
                </span>
                {t('All', '全部', 'すべて')}
              </button>
              <button
                aria-pressed={favorite}
                onClick={() => {
                  setFavorite(true)
                  setFolder('')
                }}
              >
                <span>
                  <Icon name="heart" size={37} />
                </span>
                {t('Favorites', '最愛', 'お気に入り')}
              </button>
              {folders.map(name => (
                <button
                  key={name}
                  aria-pressed={folder === name}
                  onClick={() => {
                    setFolder(name)
                    setFavorite(false)
                  }}
                >
                  <span>
                    <Sticker item={items.find(item => item.folder === name)!} />
                  </span>
                  {name}
                </button>
              ))}
            </div>
            <div className="album-find">
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                className="studio-field"
                aria-label={t('Find a sticker', '搜尋貼圖', 'スタンプを検索')}
                placeholder={t('Find a sticker', '搜尋貼圖', 'スタンプを検索')}
              />
              <button
                type="button"
                className="quiet-action shrink-0"
                onClick={() => {
                  setSelecting(!selecting)
                  setSelected([])
                }}
              >
                {selecting ? t('Done', '完成', '完了') : t('Select', '選取', '選択')}
              </button>
            </div>
            {selecting && (
              <div className="editor-tools">
                <button
                  type="button"
                  className="text-link"
                  disabled={!visible.length}
                  onClick={() => setSelected(visible.slice(0, max).map(item => item.id))}
                >
                  {visible.length > max
                    ? t('Select first 40', '選取前 40 張', '先頭40枚')
                    : t('Select all', '全選', 'すべて選択')}
                </button>
                <button type="button" className="studio-tool" onClick={() => setSelected([])}>
                  {t('Clear', '清除', '解除')}
                </button>
              </div>
            )}
            {!visible.length && (
              <p className="album-info py-8">
                {t('No stickers here yet.', '這裡還沒有貼圖。', 'ここにはまだスタンプがありません。')}
              </p>
            )}
            <div className="album-grid">
              {visible.map(item => {
                const index = selected.indexOf(item.id)
                return (
                  <div key={item.id} className="album-card">
                    <button
                      type="button"
                      className="album-open"
                      onClick={() => choose(item.id)}
                      aria-pressed={selecting ? index >= 0 : undefined}
                      disabled={selecting && count === max && index < 0}
                    >
                      <Sticker item={item} />
                      <span>{item.name}</span>
                      {selecting && index >= 0 && <b>{index + 1}</b>}
                    </button>
                    {!selecting && (
                      <button
                        className="favorite"
                        aria-pressed={item.favorite}
                        aria-label={t(
                          'Favorite ' + item.name,
                          '收藏「' + item.name + '」',
                          item.name + 'をお気に入りに追加', `รายการโปรด ${item.name}`
                        )}
                        onClick={() => change({ favorite: !item.favorite }, [item.id])}
                      >
                        <Icon name="heart" size={19} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            {selecting && (
              <div className="album-tray">
                <div className="editor-tools">
                  <strong aria-live="polite">
                    {t(count + ' selected', '已選 ' + count + ' 張', count + '枚を選択中', `เลือกแล้ว ${count} รูป`)}
                  </strong>
                  <button className="action" type="button" disabled={!line} onClick={() => setView('line')}>
                    {t('LINE ZIP', '下載 LINE ZIP', 'LINE用ZIP')}
                  </button>
                </div>
                {!line && (
                  <p>
                    {t(
                      'For LINE, select 8, 16, 24, 32 or 40 stickers.',
                      'LINE 貼圖組需選 8、16、24、32 或 40 張。',
                      'LINE用には8、16、24、32、40枚のいずれかを選択してください。'
                    )}
                  </p>
                )}
                {!!count && <Actions setView={setView} />}
              </div>
            )}
          </>
        )}
        {first && view === 'gift' && <GiftDialog items={chosen} close={close} />}
        {first && view === 'open' && (
          <Dialog
            open
            onOpenChange={open => {
              if (!open) close()
            }}
          >
            <DialogContent>
              <DialogTitle className="heading text-2xl mr-8 break-all">{first.name}</DialogTitle>
              <DialogDescription className="sr-only">
                {t('Saved sticker', '已儲存的貼圖', '保存したスタンプ')}
              </DialogDescription>
              {rename === undefined ? (
                <button
                  type="button"
                  className="text-link -mt-2 justify-self-start"
                  onClick={() => setRename(first.name)}
                >
                  <Icon name="edit" size={17} />
                  {t('Rename', '重新命名', '名前を変更')}
                </button>
              ) : (
                <form
                  className="flex gap-2"
                  onSubmit={e => {
                    e.preventDefault()
                    if (rename.trim()) void change({ name: rename.trim() })
                  }}
                >
                  <input
                    className="studio-field"
                    aria-label={t('Name', '名稱', '名前')}
                    maxLength={36}
                    value={rename}
                    onChange={e => setRename(e.target.value)}
                  />
                  <button type="submit" className="quiet-action" disabled={!rename.trim()}>
                    {t('Save', '儲存', '保存')}
                  </button>
                </form>
              )}
              <Sticker item={first} large />
              <ShareFile image={first.file} name={first.name} />
              <Link href={'/create/instant?edit=' + first.id} className="text-link justify-self-center">
                <Icon name="sparkle" size={18} />
                {t('Remix a copy', '用副本改圖', 'コピーをアレンジ')}
              </Link>
              <Actions setView={setView} />
            </DialogContent>
          </Dialog>
        )}
        {first && (view === 'move' || view === 'delete') && (
          <Organize items={chosen} folders={folders} change={change} close={close} remove={view === 'delete'} />
        )}
        {first && (view === 'print' || view === 'wallpaper') && (
          <SheetDialog items={chosen} close={close} home={view === 'wallpaper'} />
        )}
        {line && view === 'line' && <LineSet items={chosen} close={close} />}
      </main>
    </>
  )
}
