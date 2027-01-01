'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Icon } from '@/app/components/brand'
import { useAvailability } from '@/app/components/availability'
import { useLocale } from '@/app/components/locale-provider'
import { featuredDirections } from '@/src/constants/art-directions'
import type { Words } from '@/src/lib/studio/themes'
import './samples.css'

const sunny: Words[] = [
  ['Got it!', '收到！', '了解！'],
  ['Thank you', '謝謝你', 'ありがとう'],
  ['Good morning', '早安', 'おはよう'],
  ['Big hug', '抱一個', 'ぎゅっ'],
  ['Too funny', '笑死我了', '大笑い'],
  ['On my way', '在路上了', '今行くよ'],
  ['Sorry', '對不起', 'ごめんね'],
  ['Good night', '晚安', 'おやすみ'],
]

function Animation({ url, poster, label }: { url: string; poster: string; label: string }) {
  const { t } = useLocale()
  const [frame, setFrame] = useState('')
  const [attempt, replay] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!attempt) return
    const controller = new AbortController()
    let objectUrl = ''
    async function play() {
      const res = await fetch(url, { signal: controller.signal })
      if (!res.ok) throw new Error('Unable to load sticker')
      const file = await res.blob()
      if (controller.signal.aborted) return
      // A fresh object URL restarts a finite APNG even when the response is cached.
      objectUrl = URL.createObjectURL(file)
      setFrame(objectUrl)
    }
    void play().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, attempt])

  return (
    <button className="sunny-play" type="button" onClick={() => {
      setFrame('')
      setFailed(false)
      replay(n => n + 1)
    }}>
      <Image src={frame || poster} width={320} height={270} unoptimized alt={label}
        onError={() => { if (frame) { setFailed(true); setFrame('') } }} />
      <span className="text-link">
        <Icon name="retry" size={18} />
        {failed ? t('Try again', '再試一次', 'もう一度試す')
          : frame ? t('Replay', '重播', 'もう一度見る') : t('Play', '播放', '再生')}
      </span>
    </button>
  )
}

export default function Samples() {
  const { portraits } = useAvailability()
  const { t } = useLocale()
  const [motion, setMotion] = useState(true)
  const [index, setIndex] = useState(0)
  const options = motion
    ? sunny.map((label, i) => ({ id: 'sunny/0' + (i + 1), label, style: '' }))
    : featuredDirections.map(({ id, label }) => ({ id: 'looks/' + id, label, style: id }))
  const selected = options[index]
  const label = t(...selected.label)
  const url = '/art/' + selected.id + '.png'
  return (
    <main id="main-content" className="studio sample-book">
      <h1>{t('Free stickers', '免費貼圖', '無料スタンプ')}</h1>
      <div className="sample-switch">
        {[true, false].map(animated => (
          <button key={String(animated)} type="button" aria-pressed={motion === animated}
            onClick={() => { if (motion !== animated) { setMotion(animated); setIndex(0) } }}>
            {animated ? t('Animated', '動態貼圖', '動くスタンプ') : t('Art styles', '繪畫風格', '画風を選ぶ')}
          </button>
        ))}
      </div>
      <div className="sample-layout">
        <section className="sample-stage">
          <h2 aria-live="polite">{label}</h2>
          {motion
            ? <Animation key={url} url={url} poster={'/art/' + selected.id + '.webp'} label={label} />
            : <Image src={url} unoptimized width={320} height={270} alt={label} />}
          <a className="action" href={url} download={selected.id.replace('/', '-') + '.png'}>
            <Icon name="download" />{motion ? t('Save animation', '儲存動畫', 'アニメを保存') : t('Save image', '儲存圖片', '画像を保存')}
          </a>
        </section>
        <div className="sample-tray">
          {options.map(({ id, label }, i) => (
            <button type="button" key={id} aria-pressed={index === i} onClick={() => setIndex(i)}>
              <Image src={'/art/' + id + (motion ? '.webp' : '.png')} alt={t(...label)} width={136} height={116} unoptimized />
            </button>
          ))}
        </div>
      </div>
      {motion ? <p className="lead">
        {t('Save as an animated PNG. Some chat apps show only the first frame. Saving a file doesn’t add it to your LINE keyboard.',
          '儲存為動態 PNG。部分通訊軟體只會顯示第一張圖，儲存後不會自動加入 LINE 貼圖選單。',
          'アニメーションPNGで保存します。アプリによっては最初の画像だけが表示されます。LINEのスタンプ一覧には追加されません。')}
      </p> : portraits && <Link href={'/create?new=1&art=' + selected.style} className="text-link mt-5">
        {t('Try this style on my photo', '用我的照片試試這個畫風', '自分の写真でこの画風を試す')}<Icon name="right" />
      </Link>}
    </main>
  )
}
