import { hasPortraits } from '@/src/lib/config'
import Link from 'next/link'
import Image from 'next/image'
import { HeroDeck } from './sticker-samples'
import { cutoutDescription, getLocale } from '@/src/lib/server-locale'
import { Icon } from '../brand'

function Twinkle({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 48 54" fill="#ffcb32" stroke="#5d3620" strokeWidth="3.5" strokeLinejoin="round">
      <path d="M21 3q4 20 22 23Q26 30 22 51 17 32 3 27 20 20 21 3Z" />
    </svg>
  )
}

export async function Hero() {
  const { t } = await getLocale()
  const portraits = hasPortraits()
  return (
    <section className="meadow">
      <div className="hero-inner">
        <h1>
          {t('One photo.', '一張照片', '写真1枚が')}<br />
          <em>{t('8 stickers.', '變 8 張貼圖', '8つのスタンプに')}</em>
        </h1>
        <div className="before-after">
          <figure className="snapshot">
            <Twinkle className="flash flash-left" />
            <Image unoptimized src="/art/portrait.webp" width={760} height={760} priority
              alt={t('A smiling woman in a yellow cardigan', '穿著黃色外套、笑容燦爛的女士', '黄色のカーディガンを着てほほ笑む女性')} />
            <figcaption>{t('Your photo', '你的照片', '元の写真')}</figcaption>
          </figure>
          <svg aria-hidden="true" className="swoop" width="100" height="60" viewBox="0 0 100 60" stroke="#4c3026" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 35Q39 6 62 23Q72 36 53 39Q31 39 49 19Q65 5 94 23M80 4L94 23 74 29" />
          </svg>
          <figure className="heart-sticker">
            <Twinkle className="flash flash-high" />
            <Twinkle className="flash flash-low" />
            <HeroDeck />
          </figure>
        </div>
        <div className="hero-copy">
          <p>{!portraits ? cutoutDescription(t) : t('Make replies for your LINE chats with your own face and words. Try 100 free themes or let AI draw you.',
            '用自己的表情和口頭禪，在 LINE 群組回一句。免費選 100 款主題，也能讓 AI 幫你畫。',
            'あなたの顔といつものひと言で、LINEの返事を作ろう。100種類の無料テーマも、AIの似顔絵も。')}</p>
          <Link href={portraits ? '/create' : '/create/instant'} className="action action-large">
            <Icon name="photo" size={26} /> {t('Make your stickers', '開始製作貼圖', 'スタンプを作る')}
          </Link>
          {portraits ? <Link href="/create/instant" className="text-link hero-instant">
            <Icon name="camera" size={21} />{t('Cut out a photo on this device','直接在手機上去背','この端末で写真を切り抜く')}
          </Link> : <Link href="/create/styles?example=garden&set=1" className="text-link hero-instant">
            {t('Try a sample set', '試用範例貼圖組', 'サンプルセットを試す', 'ลองชุดตัวอย่าง')}
          </Link>}
          <div className="hero-note">{t('No app or sign-up needed','免下載 App，免註冊','アプリのインストールも登録も不要')}</div>
        </div>
      </div>
      <Image unoptimized className="hills" src="/art/landscape.webp" width={2172} height={724} alt="" priority />
    </section>
  )
}
