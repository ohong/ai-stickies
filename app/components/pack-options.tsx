import Image from 'next/image'
import Link from 'next/link'
import { PACK_PRODUCTS, getPackPrice, packName, type PackProduct } from '@/src/constants/pack-price'
import { translator, type Locale } from '@/src/lib/locale'

const pictures = { personal: 'wave', animated: 'laugh', deluxe: 'thanks' }

type Selection = { product: PackProduct; choose: (product: PackProduct) => void }
export function PackOptions({ locale, selection }: { locale: Locale; selection?: Selection }) {
  const t = translator(locale)
  return <div className="grid gap-3 text-left">
    {PACK_PRODUCTS.map(product => {
      const { formatted, stickerCount, redraws, animated } = getPackPrice(product, locale)
      const content = <>
        {selection ? <input className="size-5 shrink-0 accent-primary" type="radio" name="product" value={product}
          checked={selection.product === product} onChange={() => selection.choose(product)} /> :
          <Image unoptimized width={76} height={76} className="w-[18%] max-w-20 object-contain" alt="" src={'/art/' + pictures[product] + '.webp'} />}
        <span className="min-w-0 grow">
          <strong className="block text-xl leading-tight">{packName(t, product)}</strong>
          <span className="block pt-1 text-base leading-snug text-muted-foreground">
            {animated ? t('8 reactions with editable motion', '8 張表情，可自訂動態效果', '動きを選べる8枚', '8 ท่าทาง ปรับการเคลื่อนไหวได้') :
              t(`${stickerCount} illustrated reactions`, `${stickerCount} 張不同表情插畫`, `表情いろいろ ${stickerCount}枚`, `ภาพวาด ${stickerCount} ท่าทาง`)}
            {' · '}{t(`${redraws} redraw${redraws === 1 ? '' : 's'}`, `可重畫 ${redraws} 次`, `描き直し${redraws}回`, `วาดใหม่ได้ ${redraws} ครั้ง`)}
          </span>
        </span>
        <strong className="shrink-0 text-xl tabular-nums">{formatted}</strong>
      </>
      const row = 'flex items-center gap-3 rounded-[22px] border-2 px-3 py-4 sm:px-5 text-foreground'
      return selection ?
        <label key={product} className={row + ' cursor-pointer border-border bg-white hover:border-foreground has-checked:border-foreground has-checked:bg-[#fff2bd]'}>{content}</label> :
        <div className={row + ' border-[#ead6bd] bg-[#fffefa]'} key={product}>{content}</div>
    })}
  </div>
}

export function LineTerms({ locale, animated }: { locale: Locale; animated?: boolean }) {
  const t = translator(locale)
  return <p className="my-4 text-base text-pretty leading-relaxed text-muted-foreground">
    {t('Share as images right away. A set in the LINE sticker keyboard needs LINE approval and may cost extra.',
      '完成後就能以圖片傳送。要加入 LINE 貼圖鍵盤，須通過 LINE 審核，並可能另外收費。',
      'すぐに画像として送れます。LINEのスタンプ一覧に追加するには審査が必要で、別途料金がかかる場合があります。',
      'ส่งเป็นรูปภาพได้ทันที การเพิ่มลงในแถบสติกเกอร์ต้องผ่านการตรวจของ LINE และอาจมีค่าใช้จ่ายเพิ่ม')}{' '}
    <Link href={animated ? '/publish?path=animated' : '/publish'} target="_blank" rel="noopener noreferrer"
      className="font-bold underline underline-offset-4">{t('How it works', '查看步驟', '詳しい手順', 'ดูขั้นตอน')}</Link>
  </p>
}
