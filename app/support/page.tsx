import { hasLibrary } from '@/src/lib/config'
import Link from 'next/link'
import { Header } from '@/app/components/layout/header'
import { Footer } from '@/app/components/layout/footer'
import { Icon, Mascot } from '@/app/components/brand'
import { getLocale } from '@/src/lib/server-locale'

export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('Help & contact', '幫助與聯絡', 'ヘルプ・お問い合わせ', 'ช่วยเหลือและติดต่อ') }
}

export default async function Support() {
  const { t } = await getLocale()
  const email = process.env.STRIPE_SUPPORT_EMAIL?.trim()
  const topics = [
    {
      title: t('Send a sticker now', '現在傳一張貼圖', '今すぐ送りたい', 'ส่งรูปในแชต'),
      body: t('Choose an image from your library and share it with a friend or group. If LINE isn’t listed, save the image and attach it in chat.',
        '在圖片庫選擇圖片，分享給好友或群組。如果沒看到 LINE，請先儲存圖片，再到聊天室傳送。',
        'ライブラリで画像を選び、友だちやグループと共有します。LINEが表示されない場合は画像を保存してトークに添付してください。',
        'เลือกรูปจากคลังแล้วแชร์ให้เพื่อนหรือกลุ่ม หากไม่มี LINE ในเมนู ให้บันทึกรูปแล้วแนบในแชต'),
      href: '/line', action: t('My LINE images', '我的 LINE 圖片', 'LINE用の画像', 'รูปสำหรับ LINE'),
    },
    {
      title: t('Add a set to the LINE keyboard', '加入 LINE 貼圖選單', 'スタンプ一覧に追加したい', 'เพิ่มชุดในแป้นสติกเกอร์ LINE'),
      body: t('A saved image or ZIP won’t appear on your sticker keyboard. Submit your set to LINE for review first. LINE may charge separately to download it.',
        '儲存圖片或 ZIP 不會自動加入貼圖選單。先送交 LINE 審核，下載時 LINE 可能會另行收費。',
        '保存した画像やZIPは自動で一覧には入りません。まずLINEに審査を申請します。ダウンロードには別途料金がかかる場合があります。',
        'การบันทึกรูปหรือ ZIP จะไม่เพิ่มสติกเกอร์ลงในแป้นโดยอัตโนมัติ ต้องส่งให้ LINE ตรวจสอบก่อน และอาจมีค่าใช้จ่ายในการดาวน์โหลด'),
      href: '/publish', action: t('See publishing steps', '查看上架步驟', '申請方法を見る', 'ดูขั้นตอนการเผยแพร่'),
    },
    {
      title: t('Find an order or retry a pack', '查訂單或重新製作', '購入履歴の確認と再作成', 'ตรวจสอบคำสั่งซื้อหรือลองใหม่'),
      body: t('Use the email from checkout. Open your order to check payment, resume an unfinished set or retry a failed one. Don’t pay twice.',
        '請使用結帳時的電子郵件登入。打開訂單確認付款、繼續製作或重試，請勿重複付款。',
        '決済時のメールアドレスでログインし、注文から入金の確認や再作成を行えます。重複して購入しないでください。',
        'เข้าสู่ระบบด้วยอีเมลที่ใช้ชำระเงิน เปิดคำสั่งซื้อเพื่อตรวจสอบ ทำต่อ หรือลองใหม่หากไม่สำเร็จ อย่าชำระเงินซ้ำ'),
      href: '/history', action: t('Check my orders', '查看我的訂單', '注文を確認する', 'ดูคำสั่งซื้อ'),
    },
  ]
  return <>
    <Header />
    <main id="main-content" className="max-w-2xl mx-auto px-5 pb-16">
      <div className="flex items-center gap-4 mb-6">
        <Mascot pose="heart" size={96} />
        <h1 className="text-4xl">{t('How can we help?', '需要什麼協助？', 'お困りですか？', 'ให้เราช่วยอะไรบ้าง')}</h1>
      </div>
      {topics.filter(topic => topic.href !== '/history' || hasLibrary()).map(topic => <section key={topic.href} className="bg-white border-2 rounded-3xl p-5 my-4">
        <h2 className="text-2xl">{topic.title}</h2>
        <p className="my-2 text-lg">{topic.body}</p>
        <Link className="text-link" href={topic.href}>{topic.action}<Icon name="right" size={18} /></Link>
      </section>)}
      {email && /^[^\s?@&]+@[^\s?@&]+\.[^\s?@&]+$/.test(email) && <section className="pt-6">
        <h2 className="text-2xl">{t('Contact support', '聯絡客服', 'お問い合わせ', 'ติดต่อฝ่ายช่วยเหลือ')}</h2>
        <p className="my-3">{t('For order help or refunds, include your order number. Never send photos, card details or login codes.',
          '如需訂單協助或退款，請提供訂單編號。請勿傳送照片、信用卡資料或登入驗證碼。',
          'ご注文や返金のお問い合わせには注文番号を添えてください。写真、カード情報、認証コードは送信しないでください。',
          'หากสอบถามเกี่ยวกับคำสั่งซื้อหรือขอคืนเงิน โปรดระบุเลขที่คำสั่งซื้อ อย่าส่งรูป ข้อมูลบัตร หรือรหัสเข้าสู่ระบบ')}</p>
        <a href={'mailto:' + email + '?subject=AI%20Stickies'} className="text-link break-all"><Icon name="mail" />{email}</a>
      </section>}
    </main>
    <Footer />
  </>
}
