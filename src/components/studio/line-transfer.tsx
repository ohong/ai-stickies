'use client'

import { useContext, useEffect, useState } from 'react'
import { Icon } from '@/app/components/brand'
import { LineAccount } from '@/app/components/line-account'
import { useLocale } from '@/app/components/locale-provider'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

export function LineTransfer({ file, disabled }: { file: Blob; disabled?: boolean }) {
  const account = useContext(LineAccount)
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<{ url: string; expiresAt: number }>()
  const [error, setError] = useState<'limit' | 'failed' | 'expired'>()
  useEffect(() => {
    if (!link) return
    const timer = setTimeout(() => {
      setLink(undefined)
      setError('expired')
    }, link.expiresAt - Date.now())
    return () => clearTimeout(timer)
  }, [link])
  if (!account) return null

  async function prepare() {
    setBusy(true)
    setError(undefined)
    try {
      const res = await fetch('/api/line/handoff', { method: 'POST', body: file })
      if (!res.ok) {
        setError(res.status === 429 ? 'limit' : 'failed')
        return
      }
      const data = await res.json()
      if (!data.url?.startsWith('https://line.me/R/oaMessage/') || !Number.isFinite(data.expiresAt))
        throw new Error()
      setLink(data)
    } catch {
      setError('failed')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className="text-link mt-2" disabled={disabled} onClick={() => setOpen(true)}>
        <Icon name="mail" size={18} />
        {t('Send to my LINE', '傳到我的 LINE', '自分のLINEで受け取る')}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onKeyDown={e => e.stopPropagation()}>
          <DialogTitle className="heading text-2xl mr-8">
            {t('Get this image in LINE', '用 LINE 收圖', 'LINEで画像を受け取る')}
          </DialogTitle>
          <DialogDescription className="text-base">
            {link
              ? t(
                  'Open LINE and send the prefilled message to ' +
                    account +
                    '. You’ll get the image in that chat. Forward it to a friend.',
                  '打開 LINE，傳送已填好的訊息給 ' + account + '。收到圖片後就能轉傳給好友。',
                  'LINEを開き、入力済みのメッセージを' +
                    account +
                    'に送信してください。届いた画像は友だちに転送できます。', `เปิด LINE แล้วส่งข้อความที่เตรียมไว้ไปที่ ${account} เมื่อได้รับรูปในแชตนั้นแล้ว ให้ส่งต่อให้เพื่อน`
                )
              : t(
                  'We’ll upload this finished PNG privately for transfer. Anyone with the one-time code can receive it for 15 minutes. Only send the code to ' +
                    account +
                    '.',
                  '我們會暫存完成的 PNG 圖片。取得一次性代碼的人都能在 15 分鐘內領圖，請只把代碼傳給 ' +
                    account +
                    '。',
                  '完成したPNG画像を非公開で一時保存します。コードを知る人は15分間、一度だけ受け取れます。コードは' +
                    account +
                    'にだけ送ってください。', `เราจะอัปโหลด PNG ที่ทำเสร็จแล้วแบบส่วนตัวเพื่อส่งรูป ใครก็ตามที่มีรหัสแบบใช้ครั้งเดียวจะรับรูปได้ภายใน 15 นาที ส่งรหัสให้ ${account} เท่านั้น`
                )}
          </DialogDescription>
          {link ? (
            <>
              <a href={link.url} rel="noreferrer" className="action share-action" target="_blank">
                {t('Open LINE', '開啟 LINE', 'LINEを開く')}
              </a>
              <details>
                <summary>
                  {t('On a computer? Copy this message', '電腦版請複製這段訊息', 'パソコンではこの文をコピー')}
                </summary>
                <p className="select-all break-all p-3 bg-white rounded-xl mt-3">
                  {decodeURIComponent(new URL(link.url).search.slice(1))}
                </p>
              </details>
              <button className="text-link" type="button" onClick={() => setLink(undefined)}>
                {t('Get a new code', '取得新代碼', '新しいコードを取得')}
              </button>
            </>
          ) : (
            <button type="button" className="action share-action" disabled={busy || disabled} onClick={prepare}>
              {busy
                ? t('Preparing…', '準備中…', '準備中…')
                : t('Upload PNG and get code', '上傳 PNG 並取得代碼', 'PNGを送ってコードを取得')}
            </button>
          )}
          {error && (
            <p role="alert">
              {error === 'limit'
                ? t('Wait 10 seconds and try again.', '請等 10 秒再試。', '10秒待ってお試しください。')
                : error === 'expired'
                  ? t(
                      'This code expired. Get a new one.',
                      '代碼已過期，請重新取得。',
                      '期限が切れました。もう一度取得してください。'
                    )
                  : t(
                      'Couldn’t connect. Save the image and send it in LINE.',
                      '無法連線，請儲存圖片後用 LINE 傳送。',
                      '接続できませんでした。画像を保存してLINEで送信してください。'
                    )}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
