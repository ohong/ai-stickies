import Link from 'next/link'
import { hasLibrary } from '@/src/lib/config'
import { Brand } from '../brand'
import { getLocale } from '@/src/lib/server-locale'

export async function Footer() {
  const { t, locale } = await getLocale()
  return (
    <footer className="site-footer">
      <Brand />
      <nav aria-label={t('Footer', '頁尾', 'フッター')}>
        {hasLibrary() && <Link href="/gallery">{t('Gallery', '貼圖牆', 'ギャラリー')}</Link>}
        <Link href={`/${locale}#faq`}>{t('Help', '常見問題', 'ヘルプ')}</Link>
        <Link href="/terms">{t('Terms', '使用條款', '利用規約')}</Link>
        <Link href="/privacy">{t('Privacy', '隱私權', 'プライバシー')}</Link>
        <Link href="/gift">{t('Open a gift','開啟禮物','ギフトを開く','เปิดของขวัญ')}</Link>
        <Link href="/publish">{t('Publish on LINE','上架 LINE','LINEで配信','เผยแพร่ใน LINE')}</Link>
        <Link href="/support">{t('Contact', '聯絡我們', 'お問い合わせ', 'ติดต่อเรา')}</Link>
      </nav>
      <small>© {new Date().getFullYear()} AI Stickies</small>
    </footer>
  )
}
