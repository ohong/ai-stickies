'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { animateSticker, type Effect } from '@/src/lib/studio/motion'
import type { Words } from '@/src/lib/studio/themes'
import { useFileUrl } from './share-file'

export const motionChoices: [Effect, Words][] = [
  ['sparkles', ['Sparkles', '閃亮亮', 'キラキラ', 'ประกาย']],
  ['hearts', ['Hearts', '愛心', 'ハート', 'หัวใจ']],
  ['confetti', ['Confetti', '彩紙', '紙吹雪', 'กระดาษโปรย']],
  ['check', ['Check mark', '打勾', 'チェック', 'เครื่องหมายถูก']],
  ['dash', ['Speed lines', '速度線', 'スピード線', 'เส้นความเร็ว']],
  ['drops', ['Teardrops', '淚滴', '涙', 'หยดน้ำตา']],
  ['laugh', ['Laughter', '笑聲', '笑い声', 'เสียงหัวเราะ']],
  ['shock', ['Lightning', '閃電', '稲妻', 'สายฟ้า']],
  ['moon', ['Moonlight', '月光', '月明かり', 'แสงจันทร์']],
  ['music', ['Music', '音符', '音符', 'โน้ตดนตรี']],
  ['petals', ['Petals', '花瓣', '花びら', 'กลีบดอกไม้']],
  ['steam', ['Steam', '熱氣', '湯気', 'ไอน้ำ']],
  ['bubbles', ['Bubbles', '泡泡', '泡', 'ฟองอากาศ']],
]

function Preview({ file, effect }: { file: Blob; effect: Effect }) {
  const { t } = useLocale()
  const [animation, setAnimation] = useState<Blob>()
  const [failed, setFailed] = useState(false)
  const src = useFileUrl(animation)
  useEffect(() => {
    const controller = new AbortController()
    animateSticker(file, effect, controller.signal).then(
      result => { if (!controller.signal.aborted) setAnimation(result) },
      () => { if (!controller.signal.aborted) setFailed(true) }
    )
    return () => controller.abort()
  }, [file, effect])

  if (failed) return (
    <p role="alert">{t('Couldn’t animate this sticker. You can still save a static PNG.',
      '無法製作動畫，仍可儲存靜態 PNG。', 'アニメを作成できませんでした。静止画で保存できます。')}</p>
  )
  return (
    <>
      <div className="grid h-[min(32svh,270px)] place-items-center rounded-2xl bg-[#fff1c9]">
        {src ? <Image src={src} width={320} height={270} unoptimized alt={t('Preview', '預覽', 'プレビュー')}
          className="size-full min-h-0 object-contain" onError={() => setFailed(true)} />
          : <p role="status">{t('Drawing…', '製作中…', '作成中…')}</p>}
      </div>
      <div className="send-actions">
        <button className="quiet-action" type="button" disabled={!src}
          onClick={() => setAnimation(animation?.slice(0, animation.size, animation.type))}>
          <Icon name="retry" size={18} />{t('Replay', '重播', 'もう一度見る')}
        </button>
        {src && <a className="action" href={src} download={'sticker-' + effect + '.png'}>
          {t('Save animation', '儲存動畫', 'アニメを保存')}
        </a>}
      </div>
    </>
  )
}

export function MotionDialog({ file }: { file?: Blob }) {
  const { t } = useLocale()
  const [effect, setEffect] = useState<Effect>('sparkles')
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="studio-tool" disabled={!file} onClick={e => e.currentTarget.focus()}>
          <Icon name="sparkle" size={18} />{t('Animate', '加動畫', '動かす')}
        </button>
      </DialogTrigger>
      {file && (
        <DialogContent>
          <DialogTitle className="heading">{t('Add motion', '加上動畫', '動きをつける')}</DialogTitle>
          <DialogDescription>
            {t('Save an animated PNG. Some chats show only the first frame.',
              '儲存為動態 PNG。部分聊天室只會顯示第一張圖。',
              'アニメーションPNGで保存します。トークによっては最初の画像だけが表示されます。')}
          </DialogDescription>
          <div className="editor-tools">
            {motionChoices.map(([id, label]) => (
              <button key={id} type="button" className="studio-tool aria-pressed:bg-[#ffe69d]"
                aria-pressed={id === effect} onClick={() => setEffect(id)}>{t(...label)}</button>
            ))}
          </div>
          <Preview key={effect} file={file} effect={effect} />
        </DialogContent>
      )}
    </Dialog>
  )
}
