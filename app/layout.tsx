import type { Metadata, Viewport } from 'next'
import { Fredoka, Nunito, Caveat } from 'next/font/google'
import { Usage } from './components/usage'
import './globals.css'
import { Agentation } from './agentation'
import { LineProvider } from './components/line-account'
import { lineChannel } from '@/src/lib/line-channel'
import { LocaleProvider } from './components/locale-provider'
import { Availability } from './components/availability'
import { getAppUrl, hasLibrary, hasPortraits, isStripeCheckoutConfigured } from '@/src/lib/config'
import { cutoutDescription, getLocale } from '@/src/lib/server-locale'
import { getPackPrice, packName, PACK_PRODUCTS } from '@/src/constants/pack-price'

const display = Fredoka({ variable: '--display', subsets: ['latin'] })
const body = Nunito({ variable: '--body', subsets: ['latin'] })
const handwritten = Caveat({ variable: '--hand', subsets: ['latin'] })

export const viewport: Viewport = { viewportFit: 'cover', themeColor: '#fffaed' }

const appUrl = getAppUrl()

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLocale()
  const title = t('AI Stickies | Make stickers for LINE', 'AI Stickies | 自製 LINE 貼圖', 'AI Stickies | LINE で使えるスタンプ作り')
  const description = !hasPortraits() ? cutoutDescription(t) : t(
    'Make eight replies for LINE from one photo. Try a free AI portrait, 100 themes and editable messages. Send images or export a set for LINE review.',
    '從一張照片製作 8 張 LINE 日常回覆。免費試畫專屬角色，搭配 100 款主題和自訂文字。可傳送圖片或匯出貼圖組送審。',
    '写真1枚からLINEで使える8つの返事を作ろう。無料のAI似顔絵、100種類のテーマと好きな言葉で、画像を送ったりLINE審査用のセットを作れます。',
    'ทำ 8 ข้อความสำหรับ LINE จากรูปเดียว ลองภาพวาด AI ฟรี เลือกได้ 100 ธีม แก้ข้อความแล้วส่งเป็นรูป หรือส่งออกเป็นชุดให้ LINE ตรวจได้'
  )
  return {
    title: { default: title, template: '%s | AI Stickies' },
    appleWebApp: { capable: true, title: 'AI Stickies', statusBarStyle: 'default' },
    description, metadataBase: new URL(appUrl),
    openGraph: { title, description, type: 'website', locale: t('en_US', 'zh_TW', 'ja_JP', 'th_TH'), siteName: 'AI Stickies' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getLocale()
  const portraits = hasPortraits()
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication',
    name: 'AI Stickies', applicationCategory: 'DesignApplication', url: appUrl, operatingSystem: 'Web',
    offers: [
      { '@type': 'Offer', name: t('Photo stickers', '照片貼圖', '写真スタンプ', 'สติกเกอร์รูปถ่าย'), price: '0', priceCurrency: getPackPrice('personal', locale).currency.toUpperCase() },
      ...(portraits && isStripeCheckoutConfigured() ? PACK_PRODUCTS.map(id => {
        const { currency, amount } = getPackPrice(id, locale)
        return { '@type': 'Offer', name: packName(t, id), price: currency === 'jpy' ? amount : amount / 100, priceCurrency: currency.toUpperCase() }
      }) : []),
    ],
  }
  return (
    <html lang={locale} data-scroll-behavior="smooth" className={`${display.variable} ${body.variable} ${handwritten.variable}`}>
      <body className="antialiased">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
        <LocaleProvider initial={locale}>
          <Availability value={{ library: hasLibrary(), portraits }}>
            <LineProvider account={lineChannel()?.id ?? null}>{children}</LineProvider>
          </Availability>
        </LocaleProvider>
        {process.env.VERCEL === '1' && <Usage />}
        {process.env.PLAYWRIGHT_TEST !== '1' && <Agentation />}
      </body>
    </html>
  )
}
