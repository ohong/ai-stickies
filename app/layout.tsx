import type { Metadata, Viewport } from 'next'
import { Fredoka, Nunito, Caveat } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import { Agentation } from './agentation'
import { LocaleProvider } from './components/locale-provider'
import { getAppUrl, isStripeCheckoutConfigured } from '@/src/lib/config'
import { getLocale } from '@/src/lib/server-locale'
import { PACK_PRICE_CENTS } from '@/src/constants/pack-price'

const display = Fredoka({ variable: '--display', subsets: ['latin'] })
const body = Nunito({ variable: '--body', subsets: ['latin'] })
const handwritten = Caveat({ variable: '--hand', subsets: ['latin'] })

export const viewport: Viewport = { viewportFit: 'cover', themeColor: '#fffaed' }

const appUrl = getAppUrl()

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLocale()
  const title = t('AI Stickies | Make stickers for LINE', 'AI Stickies | 自製 LINE 貼圖', 'AI Stickies | LINE で使えるスタンプ作り')
  const description = t(
    'Turn one photo into stickers to share in LINE chats. Try five styles for free and save your favorites.',
    '把一張照片變成專屬貼圖，傳給 LINE 好友。免費試試五種畫風，還能儲存喜歡的貼圖。',
    '写真1枚から、LINEで送れるオリジナルスタンプを作ろう。5つの絵柄を無料で試して、お気に入りを保存できます。'
  )
  return {
    title: { default: title, template: '%s | AI Stickies' },
    description, metadataBase: new URL(appUrl),
    openGraph: { title, description, type: 'website', locale: t('en_US', 'zh_TW', 'ja_JP'), siteName: 'AI Stickies' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { locale } = await getLocale()
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication',
    name: 'AI Stickies', applicationCategory: 'DesignApplication', url: appUrl, operatingSystem: 'Web',
    offers: [
      { '@type': 'Offer', name: 'Style previews', price: '0', priceCurrency: 'USD' },
      ...(isStripeCheckoutConfigured() ? [
        { '@type': 'Offer', name: '10 stickers', price: PACK_PRICE_CENTS / 100, priceCurrency: 'USD' }
      ] : []),
    ],
  }
  return (
    <html lang={locale} data-scroll-behavior="smooth" className={`${display.variable} ${body.variable} ${handwritten.variable}`}>
      <body className="antialiased">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
        <LocaleProvider initial={locale}>{children}</LocaleProvider>
        {process.env.VERCEL === '1' && <Analytics />}
        <Agentation />
      </body>
    </html>
  )
}
