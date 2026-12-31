'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { collect, type Keepsake } from '@/src/lib/studio/collection'
import { LineTransfer } from './line-transfer'
import { liffUrl } from '@/src/lib/line-liff'
import { LinePicker } from './line-picker'
import { download } from '@/src/lib/studio/canvas'

export function useFileUrl(file?: Blob) {
  const [link, setLink] = useState<{ file: Blob; url: string }>()
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    let active = true
    queueMicrotask(() => {
      if (active) setLink({ file, url })
    })
    return () => {
      active = false
      URL.revokeObjectURL(url)
    }
  }, [file])
  return file && link?.file === file ? link.url : undefined
}

export function KeepButton({
  getItems,
  folder,
  disabled,
}: {
  getItems: () => Promise<Keepsake[]>
  folder?: string
  disabled?: boolean
}) {
  const { t } = useLocale()
  const [state, setState] = useState<'busy' | 'saved' | 'error'>()
  async function keep() {
    setState('busy')
    try {
      await collect(await getItems(), folder)
      setState('saved')
    } catch {
      setState('error')
    }
  }
  if (state === 'saved')
    return (
      <Link className="text-link" href="/collection">
        <Icon name="check" size={18} />
        {t('Kept! Open album', '已收藏！打開相簿', '保存しました。アルバムを見る')}
      </Link>
    )
  return (
    <>
      <button type="button" className="studio-tool" onClick={keep} disabled={disabled || state === 'busy'}>
        <Icon name="album" size={19} />
        {folder ? t('Keep all 8', '收藏 8 張', '8枚を保存') : t('Keep in album', '收藏到相簿', 'アルバムに保存')}
      </button>
      {state === 'error' && (
        <p role="alert">
          {t(
            'This browser couldn’t save to the album. Download the files instead.',
            '瀏覽器無法加入相簿，請直接下載。',
            'アルバムに保存できませんでした。端末にダウンロードしてください。'
          )}
        </p>
      )}
    </>
  )
}

export function ShareFile({
  image,
  name,
  disabled,
  lineImage = image,
}: {
  image?: Blob
  name: string
  disabled?: boolean
  lineImage?: Blob | null
}) {
  const { t } = useLocale()
  const [result, setResult] = useState<'failed' | 'saved' | 'copied'>()
  const [sharing, setSharing] = useState(false)
  const file = useMemo(() => {
    if (!image) return
    const title =
      name
        .replaceAll(/[\\/:*?"<>|]/g, '-')
        .trim()
        .slice(0, 64) || 'Sticker'
    return new File([image], 'AI-Stickies-' + title + '.png', { type: 'image/png' })
  }, [image, name])
  const src = useFileUrl(result === 'failed' || result === 'saved' ? file : undefined)
  const native = useMemo(() => {
    if (!file) return false
    try {
      return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] })
    } catch {
      return false
    }
  }, [file])
  const canCopy =
    !!file &&
    !native &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined' &&
    (ClipboardItem.supports?.('image/png') ?? true)

  async function copyImage() {
    if (!file || sharing || disabled) return
    setSharing(true)
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })])
      setResult('copied')
    } catch {
      setResult('failed')
    } finally {
      setSharing(false)
    }
  }

  async function share() {
    if (!file || disabled || sharing) return
    setSharing(true)
    setResult(undefined)
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setResult('failed')
    } finally {
      setSharing(false)
    }
  }
  return (
    <div className="sticker-share">
      {lineImage && <LinePicker file={lineImage} disabled={disabled || sharing} />}
      <div className="send-actions">
        {native && (
          <button type="button" className="action share-action" disabled={disabled || sharing} onClick={share}>
            <Icon name="share" />
            {t('Share', '分享', '共有')}
          </button>
        )}
        <button
          type="button"
          className={native ? 'quiet-action' : 'action'}
          disabled={!file || disabled || sharing}
          onClick={() => {
            if (file) {
              download(file, file.name)
              setResult('saved')
            }
          }}
        >
          <Icon name="download" />
          {t('Save image', '儲存圖片', '画像を保存')}
        </button>
        {canCopy && (
          <button type="button" className="quiet-action" disabled={disabled || sharing} onClick={copyImage}>
            <Icon name="copy" />
            {t('Copy image', '複製圖片', '画像をコピー')}
          </button>
        )}
      </div>
      {result === 'failed' && (
        <p className="text-destructive" role="alert">
          {t(
            'Sharing didn’t work. Save the image instead.',
            '分享失敗，請先儲存圖片。',
            '共有できませんでした。画像を保存してお試しください。'
          )}
        </p>
      )}
      {file && (!lineImage || !liffUrl || result) && (
        <p className="send-hint" aria-live="polite">
          {result === 'copied'
            ? t(
                'Copied. Paste it in your LINE chat.',
                '已複製，貼到 LINE 聊天室就可以囉。',
                'コピーしました。LINEのトークに貼り付けてください。'
              )
            : native && !result
              ? t(
                  'Tap Share, choose LINE, then pick a friend.',
                  '點「分享」，選擇 LINE，再選好友。',
                  '「共有」をタップし、LINEと送り先を選んでください。'
                )
              : t(
                  'In your LINE chat, attach the saved image from Photos or Downloads.',
                  '打開 LINE 聊天室，從相簿或下載項目選取剛才儲存的圖片。',
                  'LINEのトークで、写真やダウンロードから保存した画像を選んで送ってください。'
                )}
        </p>
      )}
      {lineImage && <LineTransfer file={lineImage} disabled={disabled || sharing} />}
      {src && !disabled && (
        <a className="open-line-photos text-link" href="https://line.me/R/nv/cameraRoll/single" rel="noreferrer">
          {t('Saved to Photos? Choose it in LINE', '已存入相簿？在 LINE 選圖', '写真に保存したらLINEで選ぶ')}
        </a>
      )}
      {src && !disabled && (
        <a className="text-link mt-1" target="_blank" rel="noopener noreferrer" href={src}>
          {t(
            'Can’t find it? Open the image to save it manually.',
            '找不到圖片？開啟圖片，再長按儲存。',
            '見つからないときは画像を開き、長押しで保存。'
          )}
        </a>
      )}
    </div>
  )
}
