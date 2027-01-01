'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { makeSubject, paint, type Subject } from '@/src/lib/studio/paint'
import { replySet } from '@/src/lib/studio/themes'
import { decode } from '@/src/lib/studio/canvas'
import { useLocale } from '../locale-provider'
import { Icon } from '../brand'

function useSubject(url: string) {
  const [value, setValue] = useState<{ url: string; subject: Subject }>()
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const res = await fetch(url, { signal: controller.signal })
      if (!res.ok) return
      const image = await decode(await res.blob(), 540)
      await document.fonts.ready
      if (!controller.signal.aborted) setValue({ url, subject: makeSubject(image) })
      image.width = 0
    }
    void load().catch(() => {})
    return () => controller.abort()
  }, [url])
  return value?.url === url ? value.subject : undefined
}

function Sample({ url, subject, reply }: { url: string; subject?: Subject; reply: number }) {
  const { t } = useLocale()
  const [theme, caption] = replySet(t)[reply]
  return (
    <span className="example-cutout">
      {subject ? (
        <canvas
          key={theme}
          aria-label={caption}
          role="img"
          className="appear"
          ref={node => {
            if (!node) return
            const art = paint(subject, { theme, caption }, 1.3)
            node.width = art.width
            node.height = art.height
            node.getContext('2d')?.drawImage(art, 0, 0)
            art.width = 0
          }}
        />
      ) : (
        <Image src={url} alt={caption} width={360} height={360} unoptimized />
      )}
    </span>
  )
}

export function HeroDeck() {
  const { t } = useLocale()
  const [index, setIndex] = useState(0)
  const url = '/art/hero.webp'
  const source = useSubject(url)
  return (
    <>
      <button
        type="button"
        className="deck"
        aria-label={t('Show another sticker', '再看一張', '別のスタンプを見る')}
        onClick={() => setIndex(v => (v + 1) % (replySet(t).length + 1))}
      >
        {index === 0 ? (
          <Image
            unoptimized
            src={url}
            width={750}
            height={750}
            priority
            alt={t(
              'The same woman as a sticker hugging a big red heart',
              '照片中的她變成了抱著大紅心的貼圖',
              '写真の女性が大きなハートを抱えたスタンプに'
            )}
          />
        ) : (
          <Sample subject={source} url={url} reply={index - 1} />
        )}
        <span className="turn-sticker">
          <Icon name="retry" size={18} />
        </span>
      </button>
      <figcaption>{t('Tap to change!', '點我換貼圖！', 'タップで変わるよ')}</figcaption>
    </>
  )
}

export function StickerSamples() {
  const { t } = useLocale()
  const [index, setIndex] = useState(0)
  const samples = [
    ['previews/chibi.png', t('Grandma', '阿嬤', 'おばあちゃん'), 'garden'],
    ['dog.webp', t('Corgi', '柯基', 'コーギー'), 'dog'],
    ['cat.webp', t('Cat', '貓咪', '猫'), 'cat'],
    ['dumplings.webp', t('Dumplings', '小籠包', '小籠包'), 'dumplings'],
  ]
  const [asset, , id] = samples[index]
  const url = '/art/' + asset
  const subject = useSubject(url)
  const link = id === 'garden' ? '/create/styles?example=garden' : '/create/instant?sample=' + id
  return (
    <section className="sample-set" id="themes">
      <div className="sample-copy">
        <h2>{t('What would you say?', '今天想回哪一句？', '今日はなんて返そう？')}</h2>
        <p>
          {t(
            'Pick a face. Tap a reply to change the words, try 100 free themes, or save the whole set.',
            '選個主角，再點一句回覆。換成你的口頭禪、試試 100 款免費主題，或把整組存起來。',
            '主役を選んで、返事をタップ。いつものひと言に書き換えたり、100種類の無料テーマを試したり、セットで保存したりできます。'
          )}
        </p>
        <div role="group" aria-label={t('Pick a face', '選擇主角', '主役を選ぶ')} className="sample-subjects">
          {samples.map(([image, name], i) => (
            <button type="button" key={image} aria-pressed={index === i} onClick={() => setIndex(i)}>
              <Image src={'/art/' + image} alt={name} width={80} height={80} unoptimized />
              {index === i && <Icon name="check" size={19} />}
            </button>
          ))}
        </div>
        <Link className="text-link" href={link + '&set=1'}>
          {t('Try all 8 replies', '試試這 8 張貼圖', '8枚セットを試す')}
          <Icon name="right" />
        </Link>
        <div>
          <Link className="text-link" href="/create/samples">
            {t('Free animated stickers', '免費動態貼圖', '無料の動くスタンプ')}
            <Icon name="right" />
          </Link>
        </div>
      </div>
      <div className="sample-sheet">
        {replySet(t).map(([theme, caption], i) => (
          <Link
            key={theme}
            prefetch={false}
            href={link + '&reply=' + i}
            aria-label={t('Edit ' + caption, '編輯「' + caption + '」', caption + 'を編集', `แก้ไข ${caption}`)}
          >
            <Sample url={url} subject={subject} reply={i} />
          </Link>
        ))}
      </div>
    </section>
  )
}
