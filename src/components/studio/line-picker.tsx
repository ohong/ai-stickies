'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { liffUrl, type Picker, type LineImage } from '@/src/lib/line-liff'

export type Prepared = { message: LineImage; expiresAt: number }
export const LineSession = createContext<{
  picker?: Picker
  canLaunch: boolean
  incoming?: Prepared & { file: Blob }
} | null>(null)

export function LinePicker({ file, disabled }: { file: Blob; disabled?: boolean }) {
  const { t } = useLocale()
  const session = useContext(LineSession)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [prepared, setPrepared] = useState<{
    file: Blob
    expiresAt: number
    code?: string
    message?: LineImage
  }>()
  const [expired, setExpired] = useState<number>()
  const current =
    prepared?.file === file ? prepared : session?.incoming?.file === file ? session.incoming : undefined
  const ready = current?.expiresAt === expired ? undefined : current
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => setExpired(ready.expiresAt), ready.expiresAt - Date.now() - 60_000)
    return () => clearTimeout(timer)
  }, [ready])
  if (!liffUrl || (session && !session.picker && (!session.canLaunch || session.incoming?.file === file))) return null
  const code = ready && 'code' in ready ? ready.code : undefined
  const picker = session?.picker

  async function send() {
    setBusy(true)
    setNotice('')
    try {
      if (picker && ready?.message && ready.expiresAt > Date.now() + 60_000) {
        // Preserve user activation for the native picker, including after a cancellation.
        const result = await picker.shareTargetPicker([ready.message])
        setNotice(
          result?.status === 'success'
            ? t('Sent in LINE.', '已用 LINE 傳送。', 'LINEで送信しました。', 'ส่งใน LINE แล้ว')
            : t(
                'Picker closed. Check your chat before sending again.',
                '已關閉選單，再傳送前請確認聊天室。',
                '送信前にトークをご確認ください。',
                'ปิดหน้าต่างแล้ว โปรดตรวจสอบแชตก่อนส่งอีกครั้ง'
              )
        )
        return
      }
      const response = await fetch('/api/line/liff' + (picker ? '' : '?launch'), {
        method: 'POST',
        body: file,
        signal: AbortSignal.timeout(20_000),
      })
      if (response.status === 429) {
        setNotice(
          t(
            'Wait 10 seconds and try again.',
            '請等 10 秒再試。',
            '10秒待ってお試しください。',
            'รอ 10 วินาทีแล้วลองอีกครั้ง'
          )
        )
        return
      }
      if (!response.ok) throw new Error()
      const data = await response.json()
      setPrepared({ ...data, file })
    } catch {
      setNotice(
        t(
          'LINE unavailable. Try saving the image below.',
          'LINE 暫時無法使用，請在下方儲存圖片。',
          'LINEが使えません。下から画像を保存してください。',
          'LINE ใช้งานไม่ได้ ลองบันทึกรูปด้านล่าง'
        )
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-3 grid justify-items-center gap-2 text-center">
      {code && !disabled ? (
        <>
          <a
            className="action share-action"
            href={liffUrl + '?pickup=' + encodeURIComponent(code)}
            rel="noreferrer"
          >
            {t('Open LINE', '開啟 LINE', 'LINEを開く', 'เปิด LINE')}
          </a>
          <button type="button" className="text-link" onClick={() => setPrepared(undefined)}>
            {t('Already used? Prepare again', '已使用？重新準備', '使用済みの場合は再準備', 'ใช้ลิงก์แล้วใช่ไหม เตรียมใหม่')}
          </button>
        </>
      ) : (
        <button type="button" className="action share-action" disabled={disabled || busy} onClick={send}>
          {busy
            ? t('Please wait…', '請稍候…', 'お待ちください…', 'โปรดรอสักครู่…')
            : ready?.message
              ? t('Choose chats in LINE', '選擇 LINE 聊天室', 'LINEで送信先を選ぶ', 'เลือกแชตใน LINE')
              : t('Prepare for LINE', '準備傳到 LINE', 'LINEで送る準備', 'เตรียมส่งใน LINE')}
        </button>
      )}
      <p role="status" className="max-w-sm text-base">
        {notice ||
          (code
            ? t(
                'Keep this link private. Anyone with it can open the image once within 15 minutes.',
                '請勿分享連結。任何人都能在 15 分鐘內用它開圖一次。',
                'リンクを知る人は15分間、一度だけ画像を開けます。共有しないでください。',
                'เก็บลิงก์ไว้เป็นส่วนตัว ผู้ที่มีลิงก์เปิดรูปได้ครั้งเดียวภายใน 15 นาที'
              )
            : ready?.message
              ? t(
                  'Send as a photo to friends or groups.',
                  '以圖片傳給好友或群組。',
                  '友だちやグループに画像として送ります。',
                  'ส่งเป็นรูปให้เพื่อนหรือกลุ่ม'
                )
              : t(
                  'Uploads only this finished image. You choose who gets it.',
                  '只會暫存這張完成的圖片，由你選擇傳送對象。',
                  '完成画像だけを一時保存します。送信先は自分で選べます。',
                  'อัปโหลดเฉพาะรูปที่ทำเสร็จแล้ว คุณเลือกผู้รับเอง'
                ))}
      </p>
    </div>
  )
}
