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
    [t('How do I get a LINE sticker set?', '怎麼製作 LINE 正式貼圖組？', 'LINEのスタンプセットにするには？'),
      t('Choose Make 8 replies, edit any of the eight and download the LINE ZIP. It includes transparent PNGs, a cover and a chat icon. Upload it to LINE Creators Market for review. LINE decides which sets it approves.',
        '點「一鍵做 8 張」，編輯後下載 LINE ZIP，裡面有透明 PNG、封面圖和聊天室標籤圖。請到 LINE Creators Market 上傳，通過 LINE 審核後才能上架。',
        '「8枚まとめて作る」で編集し、LINE用ZIPを保存します。透過PNG、メイン画像、トークルームタブ画像が入っています。LINE Creators Marketにアップロードして審査を申請してください。')],
    [t('Can I keep my photo on my phone?','照片可以留在手機裡嗎？','写真をアップロードせずに作れますか？'),
      <span key="local">{t('Use the photo cutout editor. The photo stays on your device. Keep designs in your browser album to print them or make wallpaper. Download a copy before clearing site data.',
        '用照片去背功能，照片就會留在裝置裡。收藏到瀏覽器相簿後，還能印成貼紙或做桌布。清除網站資料前，記得先下載備份。',
        '写真の切り抜きは端末内でできます。ブラウザのアルバムに保存すると、印刷や壁紙作りもできます。サイトデータを消去する前にダウンロードしてください。')}{' '}
        <Link className="underline" href="/create/instant">{t('Try a cutout','試試照片去背','写真を切り抜く')}</Link>
      </span>],
    [t('How much does it cost?', '製作貼圖要花多少錢？', '料金はいくらですか？'),
      t(`All 100 themes, eight editable replies from one picture and five AI previews are free without an account. A pack of 10 different reactions in your favorite style costs US${PACK_PRICE} once.`,
        `免註冊免費使用 100 款主題、製作 8 張日常貼圖，還能試畫 5 張 AI 預覽圖。選一種喜歡的畫風，製作一組 10 張不同表情的貼圖，只需一次付費 US${PACK_PRICE}。`,
        `100種類のテーマ、1枚の写真から作る8つの返事、5種類のAIプレビューは登録不要で無料です。好きな絵柄で10種類のリアクションを作る場合は、1セットUS${PACK_PRICE}の買い切りです。`)
        + (checkoutAvailable ? '' : t(' Pack purchases are temporarily unavailable.', '目前暫停販售貼圖組。', '現在、セットの販売を一時停止しています。'))],
    [t('What kind of photo should I use?', '什麼照片最適合？', 'どんな写真がおすすめですか？'),
      t('Use a bright photo of one person or pet, with the whole face in view. Ask before using someone else’s photo.',
        '請挑一張光線充足、臉部清楚的單人照或寵物照。使用別人的照片前，請先徵求同意。',
        '顔全体がはっきり写った明るい写真がおすすめです。1人またはペット1匹の写真を選んでください。ほかの人の写真を使うときは許可を得てください。')],
    [t('Who can see my photos?', '誰能看到我的照片？', '写真は誰に見られますか？'),
      <span key="privacy">{t('The cutout editor works on your device. If you choose AI drawing, the AI service receives your photo. Your original photo stays out of the public gallery. Only sticker packs you choose to publish appear there.',
        '照片去背是在你的裝置上完成的。選擇 AI 繪圖時，照片才會傳給 AI 服務。原始照片不會出現在公開貼圖牆，只有你主動公開的貼圖組才會顯示。',
        '写真の切り抜きは端末内で行います。AIで描く場合だけ、写真がAIサービスに送信されます。元の写真はギャラリーに掲載されません。自分で公開したスタンプセットだけが掲載されます。')}{' '}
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
