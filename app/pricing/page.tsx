import Link from 'next/link'
import { Header } from '@/app/components/layout/header'
import { Footer } from '@/app/components/layout/footer'
import { LineTerms, PackOptions } from '@/app/components/pack-options'
import { hasPortraits, isStripeCheckoutConfigured } from '@/src/lib/config'
import { cutoutDescription, getLocale } from '@/src/lib/server-locale'

export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('Pricing', '價格', '料金') }
}

export default async function PricingPage() {
  const { locale, t } = await getLocale()
  const portraits = hasPortraits()
  const checkoutAvailable = portraits && isStripeCheckoutConfigured()
  return (
    <>
      <Header />
      <main id="main-content" className="mx-auto max-w-xl px-4 py-9 sm:pb-20 text-center">
        <h1 className="text-4xl sm:text-5xl">{t('Make eight replies for free', '八張日常回覆免費做', '8つの返事を無料で作ろう', 'ทำ 8 ข้อความฟรี')}</h1>
        <p className="my-4 text-lg text-balance leading-relaxed">
          {!portraits ? cutoutDescription(t) : t('Start with one free AI portrait or a photo cutout. Add your words, try all 100 themes and export for LINE.',
            '免費試畫一張 AI 角色，或直接用照片去背。加上文字、任選 100 款主題，匯出給 LINE 使用。',
            'AI似顔絵1枚か写真の切り抜きから、言葉を添えて100種類のテーマで遊べます。LINE用の書き出しも無料です。',
            'เริ่มจากภาพวาด AI ฟรีหนึ่งรูปหรือรูปตัดพื้นหลัง ใส่คำพูด เลือกได้ครบ 100 ธีม แล้วส่งออกสำหรับ LINE')}
        </p>
        <div className="mb-9 flex flex-wrap items-center justify-center gap-4">
          {portraits && <Link className="action" href="/create">{t('Start free preview', '免費試做貼圖', '無料で試してみる')}</Link>}
          <Link className={portraits ? 'text-link' : 'action'} href="/create/instant">{t('Use the free photo editor','免費用照片做貼圖','無料で写真を切り抜く')}</Link>
        </div>
        {portraits && <>
          <h2 className="text-3xl">{t('Want a new pose for every reply?', '想每張都有不同動作嗎？', '一枚ずつ違うポーズにしたい？', 'อยากได้ท่าใหม่ทุกข้อความไหม')}</h2>
          {checkoutAvailable && <p className="mt-2 mb-5">{t('Choose a pack after your preview. Pay once, no subscription.', '看完預覽再選購。單次付費，不用訂閱。', 'プレビューを見てから選べます。買い切りで月額料金はありません。', 'ดูตัวอย่างก่อนเลือกชุด จ่ายครั้งเดียว ไม่มีค่าสมาชิก')}</p>}
          {!checkoutAvailable && <p className="mb-4 font-extrabold text-primary">{t('Pack purchases are temporarily unavailable.', '目前暫停販售貼圖組。', '現在、セットの販売は一時停止中です。')}</p>}
          <PackOptions locale={locale} />
        </>}
        <LineTerms locale={locale} />
        <Link className="text-link" href="/create/samples">{t('See sample animations', '看看動態範例', '動くサンプルを見る', 'ดูตัวอย่างภาพเคลื่อนไหว')}</Link>
      </main>
      <Footer />
    </>
  )
}
