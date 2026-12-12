import Link from 'next/link'
import { Brand } from '../brand'
import { getLocale } from '@/src/lib/server-locale'

export async function Footer() {
  const { t, locale } = await getLocale()
  return (
    <footer className="site-footer">
      <Brand />
      <nav aria-label={t('Footer', '頁尾', 'フッター')}>
        <Link href="/gallery">{t('Gallery', '貼圖牆', 'ギャラリー')}</Link>
        <Link href={`/${locale}#faq`}>{t('Help', '常見問題', 'ヘルプ')}</Link>
        <Link href="/terms">{t('Terms', '使用條款', '利用規約')}</Link>
        <Link href="/privacy">{t('Privacy', '隱私權', 'プライバシー')}</Link>
        <Link href="https://github.com/ohong/ai-stickies/issues">{t('Contact', '聯絡我們', 'お問い合わせ')}</Link>
      </nav>
      <small>© {new Date().getFullYear()} AI Stickies</small>
    </footer>
  )
}
