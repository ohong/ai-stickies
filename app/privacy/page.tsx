import { Header } from '../components/layout/header'
import { Footer } from '../components/layout/footer'
import { getLocale } from '@/src/lib/server-locale'

export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('Privacy', '隱私權政策', 'プライバシー') }
}

export default async function Privacy() {
  const { t } = await getLocale()
  return (
    <>
      <Header />
      <main id="main-content" className="mx-auto max-w-2xl space-y-6 px-6 pt-10 pb-20 text-lg leading-relaxed">
        <h1 className="text-4xl">{t('Privacy', '隱私權政策', 'プライバシー')}</h1>
        <p>{t(
          'The photo cutout editor processes camera and library photos on your device. The album keeps saved stickers, their cutouts, captions and folders in this browser, even after sign-out. Anyone who uses this browser profile can see them. Delete designs in My album or clear site data to remove the album and favorite themes.',
          '照片去背功能會在裝置上處理相機與相簿裡的照片。收藏的貼圖、去背圖、文字與資料夾會留在這個瀏覽器，登出後仍在。同一瀏覽器使用者也看得到。你可以在「我的相簿」刪除作品，或清除網站資料來移除相簿和收藏的主題。',
          '写真の切り抜きは端末内で処理します。アルバムのスタンプ、切り抜き、文字、フォルダはログアウト後もこのブラウザに残り、同じブラウザの利用者も見ることができます。マイアルバムから作品を削除するか、サイトデータを消去してアルバムとお気に入りのテーマを削除できます。'
        )}</p>
        <p>{t(
          'Preparing an image for LINE uploads a temporary copy of the finished image and a preview. Anyone with a pickup link can use it once within 15 minutes. A link to one image works for 20 minutes. A sheet of eight expires in five minutes. Our scheduled cleanup removes the temporary files. LINE manages any copies in chat.',
          '準備傳送到 LINE 時，我們會暫存完成的圖片和預覽。取得領取連結的人可在 15 分鐘內使用一次，單張圖片連結有效 20 分鐘，八張一組的圖片連結有效 5 分鐘。暫存檔將定期刪除。聊天室裡的副本由 LINE 管理。',
          'LINE送信用に完成画像とプレビューを一時保存します。受け取りリンクを知っている人は15分以内に1回使えます。1枚の画像リンクは20分、8枚セットのリンクは5分間有効で、一時ファイルは定期処理で削除します。トーク内の画像はLINEが管理します。',
          'เมื่อเตรียมส่งไป LINE เราจะอัปโหลดภาพที่เสร็จแล้วและภาพตัวอย่างชั่วคราว ผู้ที่มีลิงก์รับภาพใช้ได้ครั้งเดียวภายใน 15 นาที ลิงก์รูปเดียวมีอายุ 20 นาที ส่วนลิงก์ชุด 8 รูปมีอายุ 5 นาที เราลบไฟล์ชั่วคราวตามรอบ ส่วนภาพในแชทดูแลโดย LINE'
        )}</p>
        <p>{t('A gift file includes the stickers and your note. Anyone with the original file can open and copy it. You cannot revoke a sent copy.',
          '禮物檔包含貼圖和留言。任何拿到原始檔案的人都能開啟和複製。送出後無法撤回副本。',
          'ギフトファイルには画像とメッセージが含まれます。元のファイルを持っている人は誰でも開いてコピーできます。送信後のコピーは取り消せません。',
          'ไฟล์ของขวัญมีสติกเกอร์และข้อความของคุณ ผู้ที่มีไฟล์ต้นฉบับสามารถเปิดและคัดลอกได้ คุณไม่สามารถเรียกคืนสำเนาที่ส่งไปแล้ว')}</p>
        <p>{t(
          'AI Stickies stores your uploaded photo, style choices, pack captions and generated stickers in Supabase. A session cookie connects your browser to your work. Signing in can attach that work to your account. A separate cookie remembers your language.',
          'AI Stickies 會將你上傳的照片、選擇的畫風、貼圖組文字和生成的貼圖儲存在 Supabase。工作階段 Cookie 讓你用同一個瀏覽器找回作品。登入後，作品可以連結到你的帳號。另一個 Cookie 會記住你選擇的語言。',
          'AI Stickiesは、アップロードされた写真、選んだ絵柄、セットの文字、生成したスタンプをSupabaseに保存します。セッションCookieで作品をブラウザに紐づけます。ログインすると作品をアカウントに紐づけられます。別のCookieで言語の設定を記憶します。'
        )}</p>
        <p>{t(
          'Depending on our settings, Runway or Google Gemini via fal processes image references and prompts to draw stickers. fal queues requests and stores results so we can resume interrupted jobs. When enabled, Fireworks processes text descriptions to suggest scenes and captions. Leave sensitive details out of your descriptions.',
          '依照服務設定，Runway 或透過 fal 提供服務的 Google Gemini 會處理參考圖片及文字描述來繪製貼圖。fal 會保存背景工作請求和結果，讓中斷的工作可以繼續。啟用 Fireworks 時，它會根據你的描述建議情境和文字。請勿在描述中提供敏感資訊。',
          '設定に応じて、Runwayまたはfal経由のGoogle Geminiが参考画像と指示文を処理し、スタンプを描きます。処理を再開できるよう、falはバックグラウンドのリクエストと結果を保存します。Fireworksを使う場合は、入力された説明から場面やセリフを提案します。機密情報は入力しないでください。'
        )}</p>
        <p>{t(
          'Preview images use temporary links. Anyone who receives a link can open the image while the link is valid. Messages added to a free preview stay in your browser until you share or save the image. Publishing a pack adds it to the public gallery and enables downloads. You can remove public access from your pack page.',
          '預覽圖片使用有時效的連結。任何取得連結的人都能在有效期間內開啟圖片。加在免費預覽圖上的文字只在瀏覽器內處理，直到你分享或儲存圖片。公開貼圖組後，所有人都能在貼圖牆瀏覽和下載。你可以在貼圖組頁面取消公開。',
          'プレビュー画像のリンクには有効期限があり、期限内はリンクを知っている人が画像を開けます。無料プレビューに入れた文字は、画像の共有・保存までブラウザ内で処理されます。セットを公開すると、誰でもギャラリーから閲覧・ダウンロードできます。セットのページで公開を取り消せます。'
        )}</p>
        <p>{t(
          'Inactive anonymous sessions are scheduled for cleanup. We retain signed-in work and published packs. Stripe receives your email for checkout and receipts. We store a payment reference and the selected style for each order.',
          '我們會定期清理未登入且一段時間未使用的工作階段。已登入的作品和已公開的貼圖組會保留。Stripe 會取得你的電子郵件信箱以完成結帳和寄送收據。我們會保存每筆訂單的付款識別碼和選擇的畫風。',
          '一定期間利用のない未ログインのセッションは順次削除します。ログイン中の作品と公開したセットは保存されます。決済と領収書のためにStripeにメールアドレスを送ります。注文ごとに決済の参照番号と絵柄を保存します。'
        )}</p>
        <a className="text-link" href="/support">{t('Contact the project', '聯絡我們', 'お問い合わせ')}</a>
      </main>
      <Footer />
    </>
  )
}
