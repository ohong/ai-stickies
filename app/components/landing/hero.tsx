import Link from 'next/link'
import Image from 'next/image'
import { PACK_PRICE } from '@/src/constants/pack-price'
import { getLocale } from '@/src/lib/server-locale'
import { Icon } from '../brand'

function Twinkle({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 48 54" fill="#ffcb32" stroke="#5d3620" strokeWidth="3.5" strokeLinejoin="round">
      <path d="M21 3q4 20 22 23Q26 30 22 51 17 32 3 27 20 20 21 3Z" />
    </svg>
  )
}

export async function Hero({ checkoutAvailable }: { checkoutAvailable: boolean }) {
  const { t } = await getLocale()
  return (
    <section className="meadow">
      <div className="hero-inner">
        <h1>
          {t('Turn your photo', '把你的照片', 'あなたの写真が')}<br />
          {t('into ', '變成', '')}<em>{t('stickers', '貼圖', 'スタンプに')}</em>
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
            <Image unoptimized src="/art/hero.webp" width={750} height={750} priority
              alt={t('The same woman as a sticker hugging a big red heart', '照片中的她變成了抱著大紅心的貼圖', '写真の女性が大きなハートを抱えたスタンプに')} />
            <figcaption>{t('Your sticker!', '專屬貼圖！', 'スタンプ完成！')}</figcaption>
          </figure>
        </div>
        <div className="hero-copy">
          <p>{t('Surprise your friends on LINE with stickers that look just like you.', '用自己的表情做成貼圖，傳到 LINE 群組，給朋友一個驚喜！', 'そっくりなスタンプをLINEで送って、友だちをびっくりさせよう。')}</p>
          <Link href="/create" className="action action-large">
            <Icon name="photo" size={26} /> {t('Make your stickers', '開始製作貼圖', 'スタンプを作る')}
          </Link>
          <div className="hero-note">
            {checkoutAvailable
              ? t(`5 free previews · 10 stickers for US${PACK_PRICE}`, `免費預覽 5 種畫風 · 10 張貼圖 US${PACK_PRICE}`, `5種類のプレビューは無料 · 10枚でUS${PACK_PRICE}`)
              : t('5 free previews · No sign-up needed', '免費試做 5 種畫風，免註冊', '5種類を無料でお試し・登録不要')}
          </div>
        </div>
      </div>
      <Image unoptimized className="hills" src="/art/landscape.webp" width={2172} height={724} alt="" priority />
    </section>
  )
}
