import { hasPortraits } from '@/src/lib/config'
import { getLocale } from '@/src/lib/server-locale'
import { Mascot } from '../brand'

export async function Features() {
  const { t } = await getLocale()
  const steps = [
    ['photo', t('Pick a photo', '選一張照片', '写真を選ぶ'), hasPortraits()
      ? t('Cut out a photo on your phone, or choose a style for one free AI portrait.', '在手機上為照片去背，或挑一種畫風免費試畫一張專屬角色。', '写真を切り抜くか、好きな絵柄で無料のAI似顔絵を1枚作ります。', 'ตัดพื้นหลังรูปบนมือถือ หรือเลือกสไตล์ให้ AI วาดภาพฟรีหนึ่งรูป')
      : t('Choose a photo and adjust the cutout on your device.', '選一張照片，在裝置上調整去背範圍。', '写真を選んで、端末上で切り抜きを調整します。', 'เลือกรูปแล้วปรับขอบภาพบนอุปกรณ์ของคุณ')],
    ['draw', t('Find your style', '挑個喜歡的畫風', '絵柄を選ぶ'), t('Tap Make 8 replies for a set you can edit, from “Morning!” to “Good night”.', '點「一鍵做 8 張」，從早安到晚安，想說的話都能改。', '「8枚まとめて作る」を押せば、おはようからおやすみまで、言葉を自由に変えられます。')],
    ['heart', t('Send a smile', '傳給 LINE 好友', 'LINEで送る'), t('Send an image in LINE, print a sheet or download the ZIP for LINE Creators Market.', '用 LINE 傳送圖片、印成貼紙，或下載 ZIP 檔到 LINE Creators Market 投稿。', 'LINEで画像を送ったり、シールを印刷したり、LINE Creators Market用のZIPを保存したりできます。')],
  ] as const
  return (
    <section id="features" className="guide">
      <h2>{t('From photo to chat', '從照片到聊天室', '写真からトークへ')}</h2>
      <ol>
        {steps.map(([pose, title, body]) =>
          <li key={pose}>
            <Mascot pose={pose} size={122} />
            <h3>{title}</h3>
            <p>{body}</p>
          </li>
        )}
      </ol>
    </section>
  )
}
