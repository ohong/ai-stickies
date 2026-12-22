'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'

type Path = 'maker' | 'market' | 'animated'
const external = { target: '_blank', rel: 'noopener noreferrer' }

function Copy({ title, value }: { title: string; value: string }) {
  const { t } = useLocale()
  const [status, setStatus] = useState<'ok' | 'manual'>()
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('ok')
    } catch {
      setStatus('manual')
    }
  }
  return (
    <div className="my-3 rounded-2xl bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{title}</strong>
        <button className="quiet-action" onClick={copy}>
          <Icon name="copy" size={18} /> {t('Copy', '複製', 'コピー', 'คัดลอก')}
          <span className="sr-only">{title}</span>
        </button>
      </div>
      <p className="mt-2 select-all break-words" dir="auto">
        {value}
      </p>
      <span role="status">
        {status === 'ok'
          ? t('Copied', '已複製', 'コピーしました', 'คัดลอกแล้ว')
          : status === 'manual'
            ? t(
                'Select the text and copy it.',
                '請選取文字後複製。',
                '文字を選択してコピーしてください。',
                'เลือกข้อความแล้วคัดลอก'
              )
            : ''}
      </span>
    </div>
  )
}

function Listing() {
  const { t } = useLocale()
  const [name, setName] = useState('')
  const nickname = name.trim() || t('Mochi', '麻糬', 'もち', 'โมจิ')
  const title = t(nickname + ' Replies', nickname + '的日常', nickname + 'の日常', nickname + ' ตอบแชต')
  const description = t(
    'Say hello, thank a friend or send a little love with ' + nickname + '.',
    '跟著' + nickname + '打招呼、說謝謝，傳一點心意給朋友。',
    nickname + 'と一緒に、あいさつやありがとうの気持ちを友だちに届けよう。',
    'ส่งคำทักทาย ขอบคุณ และความรักให้เพื่อน ๆ กับ' + nickname
  )
  return (
    <>
      <label className="grid gap-2 font-bold">
        {t('Public nickname', '公開暱稱', '公開用ニックネーム', 'ชื่อเล่นที่แสดงต่อสาธารณะ')}
        <input
          maxLength={10}
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder={t('Mochi', '麻糬', 'もち', 'โมจิ')}
          className="rounded-xl border border-black/30 bg-white p-3 text-lg"
        />
      </label>
      <p className="my-2">
        {t(
          'Adapt these suggestions to match your art. LINE counts some characters twice.',
          '請依照貼圖內容調整範例。部分字元會算兩個字。',
          '絵柄に合わせて例文を調整してください。全角は2文字分です。',
          'ปรับตัวอย่างให้เข้ากับภาพของคุณ LINE นับบางอักขระเป็นสองตัว'
        )}
      </p>
      <Copy
        key={title}
        title={t('Title (40 max)', '標題（上限 40）', 'タイトル（上限40）', 'ชื่อชุด (สูงสุด 40)')}
        value={title}
      />
      <Copy
        key={description}
        title={t('Description (160 max)', '說明（上限 160）', '説明文（上限160）', 'คำอธิบาย (สูงสุด 160)')}
        value={description}
      />
    </>
  )
}

function ShopLink() {
  const { t } = useLocale()
  const [id, setId] = useState('')
  const valid = /^[1-9][0-9]{0,18}$/.test(id)
  const url = 'https://line.me/R/shop/sticker/detail/' + id
  return (
    <>
      <label className="mt-3 grid gap-2 font-bold">
        {t('Released package ID', '已上架的貼圖包 ID', '販売中のパッケージID', 'รหัสชุดที่วางขายแล้ว')}
        <input
          inputMode="numeric"
          value={id}
          aria-invalid={!!id && !valid}
          aria-describedby="package-hint"
          onChange={event => setId(event.target.value.trim())}
          className="rounded-xl border border-black/30 bg-white p-3 text-lg"
        />
      </label>
      <p id="package-hint" className="mt-2">
        {t(
          'Enter only the number after /product/ in your LINE STORE link. Check the set in LINE before sharing.',
          '只輸入 LINE STORE 網址中 /product/ 後的數字。分享前請先在 LINE 確認貼圖。',
          'LINE STOREのURLで /product/ の後にある数字だけを入力します。共有前にLINEで内容を確認してください。',
          'ใส่เฉพาะตัวเลขหลัง /product/ ในลิงก์ LINE STORE แล้วตรวจสอบชุดใน LINE ก่อนแชร์'
        )}
      </p>
      {valid && (
        <>
          <a className="action share-action mt-4" href={url} {...external}>
            {t('Open set in LINE', '在 LINE 開啟貼圖', 'LINEでセットを開く', 'เปิดชุดใน LINE')}
          </a>
          <Copy key={id} title={t('Shop link', '商店連結', 'ショップのリンク', 'ลิงก์ร้านค้า')} value={url} />
        </>
      )}
    </>
  )
}

export function Guide({ path }: { path: Path }) {
  const { t } = useLocale()
  const maker = path === 'maker'
  const animated = path === 'animated'
  const root = 'https://creator.line.me/' + t('en', 'zh-hant', 'ja', 'th') + '/'
  const storageKey = 'stickies:publish:v1:' + path
  const [checked, setChecked] = useState<string[]>([])
  const [local, setLocal] = useState(true)
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const data = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
        if (Array.isArray(data)) setChecked(data.filter(key => typeof key === 'string'))
      } catch {
        setLocal(false)
      }
    })
  }, [storageKey])
  function update(keys: string[]) {
    setChecked(keys)
    try {
      localStorage.setItem(storageKey, JSON.stringify(keys))
    } catch {
      setLocal(false)
    }
  }
  function check(key: string, text: string) {
    return (
      <label className="my-2 flex min-h-12 cursor-pointer items-start gap-3 rounded-xl bg-white p-3">
        <input
          type="checkbox"
          className="mt-0.5 size-6 shrink-0 accent-green-800"
          checked={checked.includes(key)}
          onChange={e =>
            update(e.target.checked ? [...checked, key] : checked.filter(entry => entry !== key))
          }
        />
        {text}
      </label>
    )
  }
  const heading = 'heading mb-3 text-2xl'
  return (
    <main className="mx-auto max-w-2xl space-y-8 px-5 py-8 text-lg leading-relaxed">
      <header>
        <h1 className="heading mb-3 text-4xl">
          {t('Add a set to LINE', '將貼圖加入 LINE', 'LINEにスタンプを追加', 'เพิ่มชุดสติกเกอร์ใน LINE')}
        </h1>
        <p>
          {t(
            'To use the sticker tray, submit your set to LINE for review. You control submission and release.',
            '要在貼圖欄使用，請先向 LINE 送審。送審及上架都由你操作。',
            'スタンプ欄で使うにはLINEの審査が必要です。申請と販売開始はご自身で行います。',
            'หากต้องการใช้ในถาดสติกเกอร์ คุณต้องส่งให้ LINE ตรวจสอบและเปิดขายด้วยตัวเอง'
          )}
        </p>
        <Link href="/line" className="text-link mt-2">
          {t('Send an image now', '立即傳送圖片', '今すぐ画像を送る', 'ส่งรูปตอนนี้')}
        </Link>
      </header>
      <section>
        <h2 className={heading}>
          {t('Choose your files', '選擇檔案類型', 'ファイルを選ぶ', 'เลือกไฟล์ของคุณ')}
        </h2>
        <nav className="mb-4 flex flex-wrap gap-2">
          {(['maker', 'market', 'animated'] as const).map(choice => (
            <Link
              key={choice}
              href={'/publish?path=' + choice}
              scroll={false}
              aria-current={path === choice ? 'page' : undefined}
              className={path === choice ? 'action' : 'quiet-action'}
            >
              {choice === 'maker'
                ? t('Single PNGs', '單張 PNG', '個別PNG', 'PNG แยกไฟล์')
                : choice === 'market'
                  ? t('Static ZIP', '靜態 ZIP', '静止画ZIP', 'ZIP ภาพนิ่ง')
                  : t('Animated ZIP', '動態 ZIP', 'アニメZIP', 'ZIP ภาพเคลื่อนไหว')}
            </Link>
          ))}
        </nav>
        <h3 className="font-bold">{maker ? 'LINE Sticker Maker' : 'LINE Creators Market'}</h3>
        <p>
          {maker
            ? t(
                'For a free creator download, submit from Sticker Maker with free download and no revenue sharing selected. Only the creator gets it free.',
                '想免費下載自己的貼圖，請從 Sticker Maker 送審，選擇免費下載、不分潤。僅創作者本人免費。',
                '自分だけ無料で使うには、Sticker Makerで「無料ダウンロード／売上分配額なし」を選んで申請します。無料は作者本人だけです。',
                'ส่งผ่าน Sticker Maker แล้วเลือกดาวน์โหลดฟรีโดยไม่รับส่วนแบ่งรายได้ เฉพาะผู้สร้างเท่านั้นที่ดาวน์โหลดฟรี'
              )
            : t(
                'Upload the ZIP on the web. Even the creator may need to buy the set. Use this route to keep our APNG animations.',
                '在網頁上傳 ZIP。創作者本人也可能需要購買。要保留 APNG 動畫，請用此方式。',
                'ウェブでZIPをアップロードします。作者も購入が必要な場合があります。APNGの動きを保つにはこちらを使います。',
                'อัปโหลด ZIP ผ่านเว็บ ผู้สร้างอาจต้องซื้อชุดเอง ใช้วิธีนี้เพื่อคงภาพเคลื่อนไหว APNG'
              )}
        </p>
        <p className="mt-2">
          {t(
            'Friends may need to buy their own copy. Hiding a set from search still lets anyone with the link view and buy it.',
            '朋友可能要另外購買。即使不公開搜尋，任何有連結的人仍可查看及購買。',
            '友だちは別途購入が必要な場合があります。非公開でもリンクを知る人は閲覧・購入できます。',
            'เพื่อนอาจต้องซื้อแยก แม้ซ่อนจากการค้นหา ผู้ที่มีลิงก์ก็ยังดูและซื้อได้'
          )}
        </p>
      </section>
      <section>
        <h2 className={heading}>{t('Check your artwork', '檢查貼圖', '画像を確認', 'ตรวจสอบภาพ')}</h2>
        <p>
          {local
            ? t(
                'Checkmarks for this method stay in this browser.',
                '此方式的勾選紀錄只保存在本瀏覽器。',
                'この方法のチェックはこのブラウザに保存されます。',
                'บันทึกเครื่องหมายถูกสำหรับวิธีนี้ในเบราว์เซอร์นี้เท่านั้น'
              )
            : t(
                'Progress cannot be saved in this browser.',
                '本瀏覽器無法儲存進度。',
                'このブラウザでは進捗を保存できません。',
                'เบราว์เซอร์นี้บันทึกความคืบหน้าไม่ได้'
              )}
        </p>
        {check(
          'permission',
          t(
            'I have permission to publish every face, photo and design.',
            '所有人像、照片和設計皆已獲得公開授權。',
            '人物・写真・デザインの公開許可を得ました。',
            'ฉันมีสิทธิ์เผยแพร่ใบหน้า รูปถ่าย และงานออกแบบทั้งหมด'
          )
        )}
        {check(
          'art',
          animated
            ? t(
                '8, 16 or 24 transparent APNGs, up to 320 × 270 px. At least one side reaches 270 px.',
                '8、16 或 24 張透明 APNG，最大 320 × 270 像素，至少一邊達 270。',
                '透過APNGを8・16・24枚。最大320 × 270 px、片辺は270 px以上。',
                'APNG โปร่งใส 8, 16 หรือ 24 รูป สูงสุด 320 × 270 px อย่างน้อยหนึ่งด้านยาว 270 px ขึ้นไป'
              )
            : t(
                '8, 16, 24, 32 or 40 distinct transparent PNGs up to 370 × 320 px. Text is easy to read.',
                '8、16、24、32 或 40 張不同的透明 PNG，最大 370 × 320 像素，文字清楚。',
                '異なる透過PNGを8・16・24・32・40枚。最大370 × 320 pxで文字が読みやすい。',
                'PNG โปร่งใสไม่ซ้ำ 8, 16, 24, 32 หรือ 40 รูป สูงสุด 370 × 320 px ข้อความอ่านง่าย'
              )
        )}
        {animated &&
          check(
            'motion',
            t(
              '5–20 frames, 1–4 loops and up to 4 seconds total. The first frame works as a still.',
              '5–20 格，循環 1–4 次，總長最多 4 秒。首格可當靜態圖。',
              '5〜20フレーム、1〜4ループで合計4秒以内。先頭の絵だけでも伝わります。',
              '5–20 เฟรม วน 1–4 รอบ รวมไม่เกิน 4 วินาที เฟรมแรกสื่อความหมายได้เอง'
            )
          )}
        {!maker &&
          check(
            'zip',
            t(
              'ZIP up to 60 MB, each image up to 1 MB. Check the cover and chat icon.',
              'ZIP 上限 60 MB，每張圖上限 1 MB。確認封面及聊天室圖示。',
              'ZIPは60 MB以下、各画像は1 MB以下。メイン画像とタブ画像を確認しました。',
              'ZIP ไม่เกิน 60 MB แต่ละรูปไม่เกิน 1 MB ตรวจสอบภาพหลักและไอคอนแชต'
            ) +
              ' main.png 240 × 240 ' +
              (animated ? 'APNG' : 'PNG') +
              ' · tab.png 96 × 74 PNG'
          )}
        <a
          className="text-link"
          {...external}
          href={root + 'guideline/' + (animated ? 'animationsticker/' : 'sticker/')}
        >
          {t('LINE artwork rules', 'LINE 製作規範', 'LINE制作ガイドライン', 'ข้อกำหนดภาพของ LINE')}
        </a>
      </section>
      <section>
        <h2 className={heading}>
          {t('Prepare the listing', '準備商品資訊', '販売情報を準備', 'เตรียมข้อมูลชุด')}
        </h2>
        <Listing />
      </section>
      <section>
        <h2 className={heading}>{t('Submit for review', '送交審核', '審査を申請', 'ส่งให้ตรวจสอบ')}</h2>
        <p>
          {maker
            ? t(
                'Save each PNG to Photos, or unzip the pack first. Create a sticker set in the app. Import the numbered images individually, choose a cover and preview your chats.',
                '將每張 PNG 存入相簿，有 ZIP 請先解壓縮。在 App 新增貼圖組，逐張匯入編號圖片，選擇封面並預覽聊天室。',
                'ZIPは解凍し、各PNGを写真に保存します。アプリでセットを作成し、番号付き画像を1枚ずつ読み込み、メイン画像を選んでトークを確認します。',
                'บันทึก PNG ลงอัลบั้ม หากเป็น ZIP ให้แตกไฟล์ก่อน สร้างชุดในแอป นำเข้าภาพที่มีหมายเลขทีละรูป เลือกภาพหลักแล้วดูตัวอย่างแชต'
              )
            : t(
                'Sign in to My Page, register a new set and select the matching type and count. Enter your listing, upload the ZIP under Sticker Images and preview each image.',
                '登入個人頁面，新增貼圖組並選擇正確類型及張數。填入商品資訊，在貼圖圖片頁上傳 ZIP，逐張預覽。',
                'マイページで新規登録し、種類と個数を選択。販売情報を入力し、スタンプ画像でZIPをアップロードして全画像を確認します。',
                'ลงชื่อเข้าใช้ My Page ลงทะเบียนชุดใหม่ เลือกประเภทและจำนวนให้ตรง กรอกข้อมูล อัปโหลด ZIP ในหน้า Sticker Images และตรวจสอบทุกรูป'
              )}
        </p>
        <a className="action mt-3" {...external} href={root + (maker ? 'stickermaker/' : '')}>
          {maker ? 'LINE Sticker Maker' : 'LINE Creators Market'}
        </a>
        {check(
          'submit',
          t(
            'I checked privacy, price and revenue settings, answered questions about photos and AI, and requested review.',
            '我已確認隱私、售價及分潤設定，據實填寫照片及 AI 使用情況並送審。',
            '公開範囲・価格・分配設定と写真やAIの使用に関する回答を確認し、審査を申請しました。',
            'ฉันตรวจสอบความเป็นส่วนตัว ราคา ส่วนแบ่งรายได้ ตอบเรื่องรูปถ่ายและ AI แล้วส่งตรวจสอบ'
          )
        )}
        <details>
          <summary className="cursor-pointer py-2 font-bold">
            {t(
              'What if LINE rejects it?',
              '審核不通過怎麼辦？',
              'リジェクトされたら？',
              'ถ้า LINE ปฏิเสธควรทำอย่างไร'
            )}
          </summary>
          <p>
            {t(
              'Open the rejected set under Manage Items on the Creators Market website. Read Message Center, fix the flagged items and request review again there, even if you started in Sticker Maker.',
              '在 Creators Market 網站的商品管理開啟退件貼圖。查看訊息中心，修正後在網站重新送審，即使最初使用 Sticker Maker 也一樣。',
              'Sticker Makerから申請した場合も、Creators Marketのウェブ版でアイテム管理から該当作品を開き、メッセージセンターの指摘を修正して再申請します。',
              'เปิดชุดที่ถูกปฏิเสธจาก Manage Items บนเว็บ Creators Market อ่าน Message Center แก้ไขแล้วส่งใหม่บนเว็บ แม้เริ่มจาก Sticker Maker'
            )}
          </p>
          <a className="text-link" href={root + 'review_guideline/'} {...external}>
            {t('Review rules', '審核規範', '審査ガイドライン', 'แนวทางการตรวจสอบ')}
          </a>
        </details>
      </section>
      <section>
        <h2 className={heading}>{t('After approval', '審核通過後', '承認されたら', 'หลังได้รับอนุมัติ')}</h2>
        {check(
          'release',
          t(
            'I confirmed release in LINE and downloaded the set from the shop using my creator account.',
            '我已在 LINE 確認上架，並用創作者帳號從商店下載貼圖。',
            '販売開始を確認し、作者アカウントでショップからダウンロードしました。',
            'ฉันยืนยันการวางขายใน LINE และดาวน์โหลดจากร้านค้าด้วยบัญชีผู้สร้างแล้ว'
          )
        )}
        <ShopLink />
      </section>
      <footer className="flex flex-wrap justify-between gap-3 pb-8">
        <Link href="/support" className="text-link">
          {t('Get help', '尋求協助', 'サポート', 'ขอความช่วยเหลือ')}
        </Link>
        <button className="quiet-action" disabled={!checked.length} onClick={() => update([])}>
          {t('Clear checkmarks', '清除勾選', 'チェックを解除', 'ล้างเครื่องหมายถูก')}
        </button>
      </footer>
    </main>
  )
}
