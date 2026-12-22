import Link from 'next/link'
import { PACK_PRICE } from '@/src/constants/pack-price'
import { getLocale } from '@/src/lib/server-locale'
import { Icon } from '../brand'

export async function FAQ({ checkoutAvailable }: { checkoutAvailable: boolean }) {
  const { t } = await getLocale()
  const questions = [
    [t('How do I send a sticker in LINE?', '要怎麼在 LINE 傳貼圖？', 'LINEでどうやって送りますか？'),
      <span key="line">{t('Keep your favorites in My album. Open My LINE images to send one to a chat. On a phone, you can also use Share and pick LINE. It arrives as an image.',
        '先將喜歡的貼圖放進「我的相簿」，再到「我的 LINE 圖片」傳給朋友。也可以在手機點分享並選擇 LINE。對方會收到一張圖片。',
        'お気に入りをアルバムに保存し、LINE用画像のページからトークに送れます。スマホの共有メニューからLINEを選んでも、画像として届きます。',
        'เก็บรูปโปรดในอัลบั้ม แล้วเปิดหน้ารูปสำหรับ LINE เพื่อส่งเข้าแชท หรือแตะแชร์แล้วเลือก LINE บนมือถือ ผู้รับจะได้รับเป็นรูปภาพ')}{' '}
        <Link className="underline" href="/line">{t('My LINE images','我的 LINE 圖片','LINE用画像','รูปสำหรับ LINE')}</Link>
      </span>],
    [t('How do I get a LINE sticker set?', '怎麼製作 LINE 正式貼圖組？', 'LINEのスタンプセットにするには？'),
      <span key="publish">{t('To use the sticker keyboard, submit a set for LINE review. Use LINE Sticker Maker on your phone or upload our ZIP to LINE Creators Market. Approval is up to LINE. Downloads may cost extra.',
        '要加入貼圖鍵盤，請在手機用 LINE 拍貼送審，或把 ZIP 上傳到 LINE Creators Market。由 LINE 決定是否通過，下載可能另外收費。',
        'スタンプ一覧に追加するには、スマホのLINEスタンプメーカーか、LINE Creators MarketへのZIPアップロードで審査を申請します。審査はLINEが行い、ダウンロードは有料の場合があります。',
        'ถ้าต้องการเพิ่มในแถบสติกเกอร์ ให้ส่งชุดผ่าน LINE Sticker Maker บนมือถือ หรืออัปโหลด ZIP ที่ LINE Creators Market การอนุมัติขึ้นอยู่กับ LINE การดาวน์โหลดอาจมีค่าใช้จ่าย')}{' '}
        <Link className="underline" href="/publish">{t('See the steps', '查看教學', '手順を見る', 'ดูขั้นตอน')}</Link>
      </span>],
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
