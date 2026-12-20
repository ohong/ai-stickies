import type { Metadata, Viewport } from 'next'
import { Fredoka, Nunito, Caveat } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import { Agentation } from './agentation'
import { LineProvider } from './components/line-account'
import { lineChannel } from '@/src/lib/line-channel'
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
    'Turn a selfie into eight replies for LINE. Try 100 free themes and five AI styles. Share transparent PNGs or export to LINE Creators Market.',
    '一張照片做出 8 張 LINE 日常貼圖。免費試用 100 款主題與 5 種 AI 畫風，分享透明 PNG 或下載 LINE Creators Market 用的 ZIP。',
    '写真1枚からLINEで使える8つの返事を作ろう。100種類のテーマと5つのAI絵柄を無料で試して、透過PNGやLINE Creators Market用ZIPを保存。'
  )
  return {
    title: { default: title, template: '%s | AI Stickies' },
    appleWebApp: { capable: true, title: 'AI Stickies', statusBarStyle: 'default' },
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
        <LocaleProvider initial={locale}>
          <LineProvider account={lineChannel()?.id ?? null}>{children}</LineProvider>
        </LocaleProvider>
        {process.env.VERCEL === '1' && <Analytics />}
        <Agentation />
      </body>
    </html>
  )
}
