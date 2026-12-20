import Link from 'next/link'
import Image from 'next/image'
import { Header } from '@/app/components/layout/header'
import { Footer } from '@/app/components/layout/footer'
import { PACK_PRICE } from '@/src/constants/pack-price'
import { isStripeCheckoutConfigured } from '@/src/lib/config'
import { getLocale } from '@/src/lib/server-locale'

export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('Pricing', '價格', '料金') }
}

export default async function PricingPage() {
  const { t } = await getLocale()
  const checkoutAvailable = isStripeCheckoutConfigured()
  return (
    <>
      <Header />
      <main id="main-content" className="mx-auto max-w-2xl px-5 py-12 sm:pb-24 text-center">
        <div className="flex items-end justify-center gap-2 mb-9">
          {['wave','hero','sleep'].map((name, i) => <Image key={name} unoptimized src={`/art/${name}.webp`} alt="" width={150} height={150}
            className={i === 1 ? 'w-[31%]' : i === 0 ? 'w-1/4 -rotate-12' : 'w-1/4 rotate-12'} />)}
        </div>
        <h1 className="text-4xl sm:text-6xl">{t(`10 stickers for ${PACK_PRICE}`, `10 張貼圖 US${PACK_PRICE}`, `10枚セット US${PACK_PRICE}`)}</h1>
        <div className="mx-auto mt-6 max-w-lg space-y-4 text-balance text-lg leading-relaxed">
          <p>{t('The free photo editor turns one picture into eight replies with editable words. All 100 themes, print sheets, wallpaper and LINE exports are included.',
            '用一張照片就能免費做 8 張可編輯文字的日常貼圖。100 款主題、貼紙列印、桌布和 LINE 匯出都免費。',
            '写真1枚で、言葉を変えられる8つの返事が無料で作れます。100種類のテーマ、印刷用シート、壁紙、LINE用の書き出しも無料です。')}</p>
          <Link className="text-link" href="/create/instant">{t('Use the free photo editor','免費用照片做貼圖','無料で写真を切り抜く')}</Link>
          <p>{t('Start with five free previews. You can share and save each one without signing in.',
            '先免費試做 5 種畫風。每一張都可以分享和儲存，不用註冊。',
            'まず5種類を無料でお試しください。ログインしなくても、1枚ずつ共有・保存できます。')}</p>
          <p>{t('Choose a style for 10 new reactions, editable captions and one redraw. Pay once in US dollars. No subscription.',
            '選一種畫風，製作 10 張不同表情的貼圖。可編輯文字，整組含一次重畫。美元計價，一次付清，不會自動續費。',
            '好きな絵柄で10種類のリアクションを作れます。文字の編集とセットにつき1回の描き直しが可能です。米ドルでの買い切りです。')}</p>
          {!checkoutAvailable && <p className="font-extrabold text-primary">{t('Pack purchases are temporarily unavailable.', '目前暫停販售貼圖組。', '現在、セットの販売は一時停止中です。')}</p>}
        </div>
        <Link className="action action-large mt-8" href="/create">{t('Start free preview', '免費試做貼圖', '無料で試してみる')}</Link>
      </main>
      <Footer />
    </>
  )
}
