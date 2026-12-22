import Link from 'next/link'
import { getLocale } from '@/src/lib/server-locale'
import { Header } from '../components/layout/header'
import { Footer } from '../components/layout/footer'

export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('Terms of use', '使用條款', '利用規約') }
}

export default async function Terms() {
  const { t } = await getLocale()
  return (
    <>
      <Header />
      <main id="main-content" className="mx-auto max-w-2xl space-y-6 px-6 pt-10 pb-20 text-lg leading-relaxed">
        <h1 className="text-4xl">{t('Terms of use', '使用條款', '利用規約')}</h1>
        <p>{t('Upload photos you have permission to use. Get permission from the people pictured before sharing stickers made from their photos.',
          '請只上傳你有權使用的照片。分享貼圖前，請先取得照片中人物的同意。',
          '使用する権利のある写真をアップロードしてください。写真をもとに作ったスタンプを共有する前に、写っている方の許可を得てください。')}</p>
        <p>{t('Review each image and caption before sending. A preview is free. Paid packs include the stickers and redraws shown at checkout for a one-time price. If generation fails, open your order for help or a retry. LINE may charge separately after approval.',
          '傳送前請確認圖片和文字。預覽免費。付費貼圖組為一次性購買，張數與重畫次數以結帳頁面為準。若製作失敗，請打開訂單重試或尋求協助。送審通過後，LINE 可能另外收費。',
          '送信前に画像と文字を確認してください。プレビューは無料です。セットは買い切りで、枚数と描き直し回数は購入時に表示されます。作成に失敗した場合は注文から再試行するかお問い合わせください。審査後にLINEで別料金がかかる場合があります。',
          'โปรดตรวจรูปและข้อความก่อนส่ง ดูตัวอย่างฟรี ชุดที่ซื้อจ่ายครั้งเดียวตามจำนวนรูปและสิทธิ์วาดใหม่ที่แสดงก่อนชำระเงิน หากทำไม่สำเร็จให้เปิดคำสั่งซื้อเพื่อลองใหม่หรือขอความช่วยเหลือ LINE อาจเรียกเก็บเงินแยกหลังอนุมัติ')}</p>
        <p>{t('Publishing a pack lets other people view and download it. You can unpublish it from your results. People can keep copies they already downloaded.',
          '公開貼圖組後，其他人可以瀏覽和下載。你可以在製作結果頁面取消公開，但其他人仍可保留先前下載的副本。',
          'セットを公開すると、ほかの人が閲覧・ダウンロードできます。結果画面で公開を取り消しても、すでにダウンロードされた画像は手元に残ります。')}</p>
        <p>{t('Each messaging platform decides whether to accept a submitted pack.', '各通訊平台自行決定是否接受送審的貼圖組。', '申請したセットが承認されるかどうかは各サービスが判断します。')}</p>
        <Link className="text-link" href="/privacy">{t('How we handle photos and stickers', '照片和貼圖的處理方式', '写真とスタンプの取り扱い')}</Link>
      </main>
      <Footer />
    </>
  )
}
