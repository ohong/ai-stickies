'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { notifyAccountChange } from '@/src/hooks/use-auth'
import { emailSignInMode } from '@/src/lib/config'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/src/lib/supabase/client'
import { Header } from '@/app/components/layout/header'
import { useLocale } from '@/app/components/locale-provider'
import { returnPath } from '../return-path'
import { Icon, Mascot } from '@/app/components/brand'

const showEmailCode = emailSignInMode() === 'code'

function LoginContent() {
  const { t } = useLocale()
  const searchParams = useSearchParams()
  const next = returnPath(searchParams.get('next'))
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<'link' | 'send' | 'limit' | 'code' | 'connection' | null>(
    searchParams.get('error') === 'connection' ? 'connection' : searchParams.has('error') ? 'link' : null
  )
  const connectionError = t('We couldn’t connect. Try signing in again.', '無法連線，請再試一次登入。', '接続できませんでした。もう一度ログインしてください。', 'เชื่อมต่อไม่ได้ ลองเข้าสู่ระบบอีกครั้ง')
  const [isLoading, setIsLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [restoring, setRestoring] = useState(searchParams.get('error') === 'restore')
  const [restoreFailed, setRestoreFailed] = useState(false)
  const restoreButton = useRef<HTMLButtonElement>(null)
  const emailField = useRef<HTMLInputElement>(null)
  const codeField = useRef<HTMLInputElement>(null)
  const previouslySent = useRef(false)
  useEffect(() => {
    if (restoring) restoreButton.current?.focus()
    else if (sent) codeField.current?.focus()
    else if (previouslySent.current) emailField.current?.focus()
    previouslySent.current = sent
  }, [sent, restoring])

  function finish() {
    notifyAccountChange()
    window.location.replace(new URL(next, window.location.origin).href)
  }

  async function restore() {
    setIsLoading(true)
    setRestoreFailed(false)
    try {
      const response = await fetch('/api/session')
      if (!response.ok) throw new Error('Session unavailable')
      const session = await response.json()
      if (session.data?.signedIn) finish()
      else {
        setRestoring(false)
        setSent(false)
        setError('link')
      }
    } catch {
      setRestoreFailed(true)
    } finally {
      setIsLoading(false)
    }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault()
    if (isLoading) return
    setIsLoading(true)
    setError(null)
    try {
      const response = await fetch('/auth/verify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token: code }),
      })
      if (response.ok) {
        finish()
        return
      }
      if (response.status === 503 && (await response.json()).code === 'RESTORE_SESSION') {
        notifyAccountChange()
        setRestoring(true)
        return
      }
      setError(response.status === 429 ? 'limit' : response.status >= 500 ? 'connection' : 'code')
    } catch {
      setError('connection')
    } finally {
      setIsLoading(false)
    }
  }

  async function handleMagicLink(event: React.FormEvent) {
    event.preventDefault()
    if (isLoading) return
    setError(null)
    setIsLoading(true)
    try {
      const { error } = await createClient().auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      })
      if (error) setError(error.status === 429 ? 'limit' : 'send')
      else setSent(true)
    } catch {
      setError('send')
    } finally {
      setIsLoading(false)
    }
  }
  return (
    <main id="main-content" className="max-w-md px-6 mx-auto py-12 sm:pt-20 text-center">
      <Mascot pose="letter" size={128} />
      {emailSignInMode() === 'off' ? (
        <>
          <h1 className="my-5 text-4xl">{t('Sign-in is temporarily unavailable', '目前暫時無法登入', '現在ログインできません')}</h1>
          <p className="text-lg mb-6">{t('You can still make, save and share free stickers on this device.', '你仍然可以在這台裝置上免費製作、儲存和分享貼圖。', 'この端末で無料スタンプを作成・保存・共有できます。')}</p>
          <Link href="/create" className="action">{t('Make your stickers', '開始製作貼圖', 'スタンプを作る')}</Link>
        </>
      ) : restoring ? (
        <div className="mt-6 space-y-4">
          <h1 className="text-4xl">{t('You’re signed in', '已成功登入', 'ログインしました')}</h1>
          <p role="alert">{showEmailCode
            ? t('We couldn’t restore your stickers. Try again here without requesting a new code.', '暫時無法取回貼圖，請直接重試，不必重新索取驗證碼。', 'スタンプを復元できませんでした。コードを再発行せず、ここでもう一度お試しください。')
            : t('We couldn’t restore your stickers. Try again here without requesting a new link.', '暫時無法取回貼圖，請直接重試，不必重新索取登入連結。', 'スタンプを復元できませんでした。ログインリンクを再発行せず、ここでもう一度お試しください。', 'กู้คืนสติกเกอร์ไม่ได้ ลองอีกครั้งที่นี่โดยไม่ต้องขอลิงก์ใหม่')}</p>
          <button ref={restoreButton} className="action" disabled={isLoading} onClick={restore}>
            {isLoading ? t('Restoring…', '正在取回…', '復元中…') : t('Restore my stickers', '取回我的貼圖', 'スタンプを復元')}
          </button>
          {restoreFailed && <p role="alert">{t('Still unable to connect. Please try again in a minute.', '連線仍有問題，請稍候一分鐘再試。', 'まだ接続できません。1分ほど待ってからお試しください。')}</p>}
        </div>
      ) : sent ? (
        <div className="mt-6 space-y-4 text-lg">
          <h1 className="text-4xl">{t('Check your email', '請查看信箱', 'メールをご確認ください')}</h1>
          <p role="status">{showEmailCode
            ? t('Enter the code we emailed to', '請輸入寄到這個信箱的驗證碼', '次のアドレスに届いたコードを入力してください')
            : t('We sent a sign-in link to', '登入連結已寄到', 'ログインリンクの送信先')} <strong className="break-all">{email}</strong></p>
          {showEmailCode ? (
            <form onSubmit={verify} className="grid gap-4">
              <input ref={codeField} aria-label={t('Email code', '電子郵件驗證碼', '確認コード')} required autoComplete="one-time-code"
                inputMode="numeric" pattern="[0-9]{6,10}" className="min-w-0 rounded-xl bg-white p-3 border border-input text-center text-2xl tracking-widest"
                value={code} onChange={e => { setCode(e.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, 10)); setError(null) }} />
              {error && <p className="text-destructive" role="alert">{error === 'connection' ? connectionError : error === 'limit'
                ? t('Please wait a minute and try again.', '請稍候一分鐘再試。', '1分ほど待ってから再度お試しください。')
                : t('We couldn’t verify that code. Check the latest email or request a new code.', '驗證失敗，請查看最新的信件或重新索取驗證碼。', 'コードを確認できませんでした。最新のメールを確認するか、再度コードを取得してください。')}</p>}
              <button type="submit" className="action" disabled={isLoading || code.length < 6}>
                {isLoading ? t('Checking…', '確認中…', '確認中…') : t('Sign in', '登入', 'ログイン')}
              </button>
            </form>
          ) : <p>{t('Open the link in this browser to continue.', '請用目前的瀏覽器開啟連結以完成登入。', 'このブラウザでリンクを開いてログインしてください。')}</p>}
          <button disabled={isLoading} onClick={() => { setSent(false); setError(null); setCode('') }} className="text-link">
            {showEmailCode ? t('Request another code or change email', '重新索取或更換信箱', '再送またはアドレスを変更') : t('Use a different email', '換個信箱', '別のアドレスを使う')}
          </button>
        </div>
      ) : (
        <>
          <h1 className="my-5 text-4xl">{t('Sign in to AI Stickies', '登入 AI Stickies', 'AI Stickiesにログイン')}</h1>
          <p className="text-lg text-muted-foreground text-balance">{next.startsWith('/create/styles')
            ? t('Sign in to keep your selection and buy your pack.', '登入後可保留選擇的畫風，繼續購買貼圖組。', '選んだ絵柄で購入するにはログインしてください。')
            : t('Keep your stickers and open them on any device.', '保留你的貼圖，隨時在其他裝置開啟。', 'スタンプを保存して、ほかの端末でも見られます。')}</p>
          <form onSubmit={handleMagicLink} className="mt-7 space-y-5 text-left">
            <label className="block font-bold">{t('Email address', '電子郵件信箱', 'メールアドレス')}
              <input ref={emailField} className="block mt-2 rounded-xl w-full border border-input bg-white p-3" type="email" required
                disabled={isLoading} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
            </label>
            {error && <p role="alert" className="text-destructive">{error === 'connection' ? connectionError : error === 'link'
              ? t('The link expired or opened in another browser. Request a new one here.', '連結已失效或是在其他瀏覽器開啟，請重新索取。', 'リンクが無効か別のブラウザで開かれました。もう一度お取り寄せください。')
              : error === 'limit' ? t('Please wait a minute before trying again.', '請稍候一分鐘再試。', '1分ほど待ってから再度お試しください。')
              : t('Couldn’t send the email. Check the address and try again.', '無法寄出電子郵件，請確認信箱後再試一次。', 'メールを送れませんでした。アドレスを確認してください。')}</p>}
            <button type="submit" className="action w-full" disabled={isLoading}>
              <Icon name="mail" />{isLoading ? t('Sending…', '寄送中…', '送信中…') : showEmailCode ? t('Send me a code', '寄給我驗證碼', 'コードを受け取る') : t('Email me a sign-in link', '寄給我登入連結', 'ログインリンクを送る')}
            </button>
          </form>
        </>
      )}
    </main>
  )
}

export default function LoginPage() {
  return <><Header /><Suspense><LoginContent /></Suspense></>
}
