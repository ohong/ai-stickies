'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Icon } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'

async function addCaption(file: Blob, caption: string) {
  const image = new window.Image()
  const src = URL.createObjectURL(file)
  try {
    image.src = src
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 370
    canvas.height = 320
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    const scale = Math.min(350 / image.width, 270 / image.height)
    const w = image.width * scale
    const h = image.height * scale
    context.drawImage(image, (370 - w) / 2, 270 - h, w, h)
    const body = getComputedStyle(document.body).fontFamily
    await document.fonts.ready
    let size = 42
    do {
      context.font = `900 ${size}px ${body}`
      size--
    } while (context.measureText(caption).width > 338 && size > 12)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.lineJoin = 'round'
    context.strokeStyle = '#fff'
    context.lineWidth = 7
    context.fillStyle = '#43251c'
    context.strokeText(caption, 185, 286, 338)
    context.fillText(caption, 185, 286, 338)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(), 'image/png'))
  } finally {
    URL.revokeObjectURL(src)
  }
}

interface Prepared {
  file: File
  src: string
  caption: string
  native: boolean
  name: string
}

interface SendStickerProps {
  url: string
  name: string
  preview?: { text: string; onEdit: (message: string) => void }
  disabled?: boolean
  onRefresh?: () => void
}

export function SendSticker(props: SendStickerProps) {
  return <StickerFile key={props.url} {...props} />
}

function StickerFile({ url, name, preview, disabled, onRefresh }: SendStickerProps) {
  const { t } = useLocale()
  const [original, setOriginal] = useState<Blob>()
  const [problem, setProblem] = useState<'load' | 'share' | 'caption'>()
  const [prepared, setPrepared] = useState<Prepared>()
  const text = preview?.text ?? ''
  const [editing, setEditing] = useState(Boolean(text))
  const [attempt, retry] = useState(0)
  const [sharing, setSharing] = useState(false)
  const [saveRequested, setSaveRequested] = useState(false)
  const caption = text.trim()

  useEffect(() => {
    const controller = new AbortController()
    fetch(url, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error()
        const blob = await response.blob()
        if (!blob.size || !blob.type.startsWith('image/')) throw new Error()
        if (!controller.signal.aborted) setOriginal(blob)
      })
      .catch(() => { if (!controller.signal.aborted) setProblem('load') })
    return () => controller.abort()
  }, [url, attempt])

  useEffect(() => {
    if (!original) return
    let active = true
    async function prepare(blob: Blob) {
      const output = caption ? await addCaption(blob, caption) : blob
      if (!active) return
      const file = new File([output], `AI-Stickies-${name}.png`, { type: 'image/png' })
      let native = false
      try {
        native = typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] })
      } catch {
        // Some browsers block file sharing inside embedded views. Saving still works.
      }
      setPrepared({ file, src: URL.createObjectURL(file), caption, native, name })
    }
    const timer = setTimeout(() => prepare(original).catch(() => {
      if (active) setProblem('caption')
    }), caption ? 120 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [original, caption, name])

  useEffect(() => {
    if (prepared) return () => URL.revokeObjectURL(prepared.src)
  }, [prepared])

  // Prepare the file before the tap. Mobile browsers require user activation for share().
  const ready = prepared?.caption === caption && prepared.name === name && !disabled && !sharing
  async function share() {
    if (!ready || !prepared) return
    setSharing(true)
    setProblem(undefined)
    try {
      await navigator.share({ files: [prepared.file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setProblem('share')
    } finally {
      setSharing(false)
    }
  }

  function edit(message: string) {
    preview?.onEdit(message)
    setSaveRequested(false)
    if (problem !== 'load') setProblem(undefined)
  }

  function save() {
    if (!ready || !prepared) return
    const link = document.createElement('a')
    link.href = prepared.src
    link.download = prepared.file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    setSaveRequested(true)
  }

  return (
    <div className="sticker-share">
      {preview && (
        <>
          <Image src={prepared?.caption === caption ? prepared.src : url} width={320} height={320} alt={name} className="big-sticker appear" unoptimized />
          <details className="quick-caption" open={editing} onToggle={event => setEditing(event.currentTarget.open)}>
            <summary><Icon name="edit" size={18} />{caption ? t('Edit message', '編輯文字', '文字を編集') : t('Add a message', '加上文字', 'ひと言入れる')}</summary>
            <div className="flex gap-2 mt-2">
              <input type="text" maxLength={20} value={text} aria-label={t('Message', '文字', 'メッセージ')}
                className="w-full min-w-0 rounded-xl border border-input bg-white px-3 py-2"
                placeholder={t('Good morning!', '早安！', 'おはよう！')}
                onChange={e => edit(e.target.value)} />
              <button type="button" className="size-11 shrink-0 grid place-items-center"
                aria-label={t('Clear message', '清除文字', '文字を消す')}
                onClick={() => edit('')}>
                <Icon name="close" />
              </button>
            </div>
            <div className="flex flex-wrap justify-center gap-x-2 mt-2">
              {[t('Love you!', '愛你喔！', '大好き！'), t('Thanks!', '謝謝！', 'ありがとう！'), t('Good night', '晚安', 'おやすみ')].map(phrase => (
                <button type="button" key={phrase} className="min-h-11 px-2 rounded-xl bg-secondary font-bold" onClick={() => edit(phrase)}>{phrase}</button>
              ))}
            </div>
          </details>
        </>
      )}
      {problem === 'load' ? (
        <div role="alert">
          <p>{t('The sticker couldn’t load. Try again or refresh this page.', '貼圖載入失敗。請再試一次或重新整理頁面。', '画像を読み込めません。もう一度試すか、ページを更新してください。')}</p>
          <button type="button" className="text-link" onClick={() => { setProblem(undefined); onRefresh?.(); retry(attempt + 1) }}>
            {t('Try again', '再試一次', 'もう一度試す')}
          </button>
        </div>
      ) : (
        <>
          <div className="send-actions">
            {prepared?.native && (
              <button type="button" className="action share-action" disabled={!ready} onClick={share}>
                <Icon name="share" /> {t('Share', '分享', '共有')}
              </button>
            )}
            <button type="button" className={prepared?.native ? 'quiet-action' : 'action'} disabled={!ready} onClick={save}>
              <Icon name="download" /> {t('Save image', '儲存圖片', '画像を保存')}
            </button>
          </div>
          {problem && <p className="text-destructive" role="alert">{problem === 'share'
            ? t('Sharing didn’t work. Save the image instead.', '分享失敗，請先儲存圖片。', '共有できませんでした。画像を保存してお試しください。')
            : t('Couldn’t add the message. Clear it to save the image.', '無法加上文字，請清除文字後儲存圖片。', '文字を追加できませんでした。文字を消して画像を保存してください。')}</p>}
          {prepared && <p className="send-hint" aria-live="polite">
            {prepared.native && !saveRequested && problem !== 'share'
              ? t('Tap Share, choose LINE, then pick a friend.', '點「分享」，選擇 LINE，再選好友。', '「共有」をタップし、LINEと送り先を選んでください。')
              : t('In your LINE chat, attach the saved image from Photos or Downloads.', '打開 LINE 聊天室，從相簿或下載項目選取剛才儲存的圖片。', 'LINEのトークで、写真やダウンロードから保存した画像を選んで送ってください。')}
          </p>}
          {ready && prepared && (saveRequested || problem === 'share') && (
            <a className="text-link mt-1" target="_blank" rel="noopener noreferrer" href={prepared.src}>
              {t('Can’t find it? Open the image to save it manually.', '找不到圖片？開啟圖片，再長按儲存。', '見つからないときは画像を開き、長押しで保存。')}
            </a>
          )}
        </>
      )}
    </div>
  )
}
