import { getLocale } from '@/src/lib/server-locale'
import { Mascot } from '../brand'

export async function Features() {
  const { t } = await getLocale()
  const steps = [
    ['photo', t('Pick a photo', '選一張照片', '写真を選ぶ'), t('Take a photo for a quick cutout, or upload a selfie for five free AI drawings.', '拍張照直接去背，或上傳自拍，免費試畫 5 種 AI 畫風。', '撮った写真をそのまま切り抜くか、自撮りをアップロードして5種類のAI似顔絵を無料で作れます。')],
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
