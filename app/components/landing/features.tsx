import { getLocale } from '@/src/lib/server-locale'
import { Mascot } from '../brand'

export async function Features() {
  const { t } = await getLocale()
  const steps = [
    ['photo', t('Pick a photo', '選一張照片', '写真を選ぶ'), t('Choose a clear picture of yourself or your pet.', '挑一張自己或毛小孩的正面照，臉越清楚越好。', '自分やペットの顔がはっきり写った写真を選びます。')],
    ['draw', t('Find your style', '挑個喜歡的畫風', '絵柄を選ぶ'), t('Try five looks, from a tiny cartoon to a detailed portrait.', '從可愛Ｑ版到寫實風，免費試試五種不同畫風。', 'ちびキャラからリアルな似顔絵まで、5つの絵柄を試せます。')],
    ['heart', t('Send a smile', '傳給 LINE 好友', 'LINEで送る'), t('Share the image with a friend or save it for the next family chat.', '直接分享圖片，也可以先存起來，下次在家庭群組裡用。', '画像として友だちに送ったり、保存して家族のグループで使ったりできます。')],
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
