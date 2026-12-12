import Link from 'next/link'
import { PACK_PRICE } from '@/src/constants/pack-price'
import { getLocale } from '@/src/lib/server-locale'
import { Icon } from '../brand'

export async function FAQ({ checkoutAvailable }: { checkoutAvailable: boolean }) {
  const { t } = await getLocale()
  const questions = [
    [t('How do I send a sticker in LINE?', '要怎麼在 LINE 傳貼圖？', 'LINEでどうやって送りますか？'),
      t('Pick a sticker and tap Share. Choose LINE, then a friend. If LINE isn’t listed, save the image and attach it from your photos in the chat. Stickers are sent as images and don’t appear in the LINE sticker keyboard.',
        '選好貼圖後，點「分享」，再選 LINE 和好友。找不到 LINE 時，先儲存圖片，再到 LINE 聊天室從相簿傳送。貼圖是以圖片傳送，不會加入 LINE 的貼圖鍵盤。',
        'スタンプを選んで「共有」をタップし、LINEと送り先を選びます。LINEが表示されないときは、画像を保存してトークの写真から送ってください。画像として届き、LINEのスタンプ一覧には追加されません。')],
    [t('How much does it cost?', '製作貼圖要花多少錢？', '料金はいくらですか？'),
      t(`You can make and save previews for free without an account. A pack of 10 different reactions in your favorite style costs US${PACK_PRICE} once.`,
        `不用註冊就能免費試做和儲存預覽圖。選一種喜歡的畫風，製作一組 10 張不同表情的貼圖，只需一次付費 US${PACK_PRICE}。`,
        `登録なしで無料でプレビューを作成・保存できます。好きな絵柄で10種類のリアクションを作る場合は、1セットUS${PACK_PRICE}の買い切りです。`)
        + (checkoutAvailable ? '' : t(' Pack purchases are temporarily unavailable.', '目前暫停販售貼圖組。', '現在、セットの販売を一時停止しています。'))],
    [t('What kind of photo should I use?', '什麼照片最適合？', 'どんな写真がおすすめですか？'),
      t('Use a bright photo of one person or pet, with the whole face in view. Ask before using someone else’s photo.',
        '請挑一張光線充足、臉部清楚的單人照或寵物照。使用別人的照片前，請先徵求同意。',
        '顔全体がはっきり写った明るい写真がおすすめです。1人またはペット1匹の写真を選んでください。ほかの人の写真を使うときは許可を得てください。')],
    [t('Who can see my photos?', '誰能看到我的照片？', '写真は誰に見られますか？'),
      <span key="privacy">{t('The AI service uses your photo to draw the stickers. Your original photo stays out of the public gallery. Only sticker packs you choose to publish appear there.',
        'AI 服務會使用你的照片繪製貼圖。原始照片不會出現在公開貼圖牆，只有你主動公開的貼圖組才會顯示。',
        'AIサービスが写真をもとにスタンプを描きます。元の写真はギャラリーに掲載されません。自分で公開したスタンプセットだけが掲載されます。')}{' '}
        <Link className="underline" href="/privacy">{t('Privacy details', '瞭解隱私權政策', 'プライバシーについて')}</Link>
      </span>],
  ]
  return (
    <section className="faq" id="faq">
      <h2>{t('Questions?', '常見問題', 'よくある質問')}</h2>
      {questions.map(([question, answer], index) => (
        <details key={index}>
          <summary>{question}<Icon name="plus" /></summary>
          <p>{answer}</p>
        </details>
      ))}
      <Link className="action" href="/create">{t('Try a free preview', '免費試做貼圖', '無料で試してみる')}<Icon name="right" /></Link>
    </section>
  )
}
