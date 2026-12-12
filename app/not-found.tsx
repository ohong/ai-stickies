import Link from 'next/link'
import { Header } from './components/layout/header'
import { Mascot } from './components/brand'
import { getLocale } from '@/src/lib/server-locale'

export default async function NotFound() {
  const { t } = await getLocale()
  return (
    <>
      <Header />
      <main id="main-content" className="text-center py-20 px-5">
        <Mascot pose="letter" />
        <h1 className="my-6 text-4xl">{t('We couldn’t find that page', '找不到這個頁面', 'ページが見つかりません')}</h1>
        <Link className="text-link" href="/">{t('Go home', '回首頁', 'ホームに戻る')}</Link>
      </main>
    </>
  )
}
