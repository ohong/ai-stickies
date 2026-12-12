'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useLocale } from '../locale-provider'
import { Icon } from '../brand'

export function ChatDemo() {
  const { t } = useLocale()
  const replies = [
    ['wave', t('Good morning!', '早安！', 'おはよう！'), t('Waving hello', '揮手打招呼', '手を振って挨拶')],
    ['laugh', t('Grandpa sent a selfie to the wrong group again.', '阿公又把自拍照傳錯群組了。', 'おじいちゃん、また別のグループに自撮りを送っちゃったよ。'), t('Laughing', '笑到流淚', '大笑い')],
    ['dumplings', t('What’s for lunch?', '午餐吃什麼？', 'お昼は何にする？'), t('Dumplings', '吃小籠包', '小籠包')],
    ['sleep', t('Still awake?', '還沒睡嗎？', 'まだ起きてる？'), t('Asleep', '睡著了', 'すやすや')],
    ['cat', t('I got the job!', '我錄取了！', '採用されたよ！'), t('Cat celebrating', '小貓歡呼', '喜ぶ猫')],
    ['thanks', t('I saved you a slice of cake.', '我有留一塊蛋糕給你。', 'ケーキ取っておいたよ。'), t('Thank you', '好感動', 'ありがとう')],
    ['dog', t('We’re going for a walk?', '要去散步了嗎？', 'お散歩に行く？'), t('Curious puppy', '好奇的小狗', '首をかしげる犬')],
    ['yes', t('Dinner at seven?', '七點一起吃飯？', '夕飯は7時でいい？'), t('Thumbs up', '比讚', 'いいね')],
  ]
  const [index, setIndex] = useState(2)
  const [sticker, , label] = replies[index]

  return (
    <section className="conversation" id="examples">
      <div className="conversation-text">
        <h2>{t('A little you for every reply', '每個表情都是你', 'いつもの返事をあなたらしく')}</h2>
        <p>{t('Tap a sticker to try it in a family chat. This is a preview, so nothing gets sent.', '點一下貼圖，看看在家庭群組裡的效果。這是示範，不會真的送出。', 'スタンプをタップして、家族のトークで試してみよう。実際には送信されません。')}</p>
        <Link className="text-link" href="/create">{t('Make one with my photo', '換我的照片試試看', '自分の写真で試す')} <Icon name="right" /></Link>
      </div>
      <div className="chat">
        <div className="chat-title">{t('Family chat', '我們這一家', '家族のトーク')}</div>
        <div className="chat-screen" aria-live="polite" aria-atomic="true">
          <div className="chat-messages">
            {replies.map(([id, message], i) => (
              <span key={id} className="incoming" aria-hidden={i !== index}>{message}</span>
            ))}
          </div>
          <Image key={sticker} src={`/art/${sticker}.webp`} alt={label} width={152} height={152} className="appear" unoptimized />
        </div>
        <div className="tray">
          {replies.map(([image, , alt], i) => (
            <button type="button" key={image} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <Image src={`/art/${image}.webp`} alt={alt} width={90} height={90} unoptimized />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
