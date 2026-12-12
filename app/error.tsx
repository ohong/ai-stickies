'use client'

import Link from 'next/link'
import { useLocale } from './components/locale-provider'
import { Mascot } from './components/brand'

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useLocale()
  return (
    <main className="mx-auto py-24 px-5 text-center">
      <Mascot pose="draw" />
      <h1 className="my-7 text-4xl">{t('Something went wrong', '出了點問題', 'エラーが発生しました')}</h1>
      <button onClick={reset} className="action">{t('Try again', '再試一次', 'もう一度試す')}</button>
      <div className="mt-4"><Link className="text-link" href="/">{t('Go home', '回首頁', 'ホームに戻る')}</Link></div>
    </main>
  )
}
