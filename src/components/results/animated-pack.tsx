'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Icon } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'
import { reactionLabel } from '@/src/lib/locale'
import { getStickerFilename } from '@/src/constants/line-specs'
import { animatedSet, animateSticker, reaction, type Effect } from '@/src/lib/studio/motion'
import { motionChoices } from '@/src/components/studio/motion-dialog'
import { PublishingGuide } from '@/src/components/studio/publishing-guide'
import { useFileUrl } from '@/src/components/studio/share-file'

type Sticker = { imageUrl: string; emotion?: string | null; textContent?: string | null }
type Clip = Sticker & { effect: Effect; source?: Blob; animation?: Blob; failed?: boolean }

export function AnimatedPack({ stickers }: { stickers: Sticker[] }) {
  const { t } = useLocale()
  if (stickers.length !== 8) return <p role="alert">
    {t('All 8 stickers are needed to animate this pack.', '需要全部 8 張貼圖才能製作動畫。', 'アニメには8枚のスタンプが必要です。', 'ต้องมีสติกเกอร์ครบ 8 รูปเพื่อสร้างภาพเคลื่อนไหว')}
  </p>
  return <Editor key={JSON.stringify(stickers)} stickers={stickers} />
}

function Editor({ stickers }: { stickers: Sticker[] }) {
  const { t } = useLocale()
  const [clips, setClips] = useState<Clip[]>(() => stickers.map(item => ({
    ...item, effect: reaction(item.emotion),
  })))
  const [selected, select] = useState(0)
  const [archive, setArchive] = useState<Blob>()
  const [failed, setFailed] = useState(false)
  const clip = clips[selected]
  const [replay, setReplay] = useState<{ original: Blob; copy: Blob }>()
  const preview = useFileUrl(replay && replay.original === clip.animation ? replay.copy : clip.animation)
  function playAgain() {
    const file = clip.animation
    if (file) setReplay({ original: file, copy: file.slice(0, file.size, file.type) })
  }
  const zip = useFileUrl(archive)
  const count = clips.filter(item => item.animation).length

  // Only one decoder/encoder at a time. Reuse unmodified files when an effect changes.
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const next = clips.find(item => !item.animation && !item.failed)
    async function render() {
      if (!next) {
        const files = clips.flatMap(item => item.animation ?? [])
        if (files.length === clips.length && clips[0].source) {
          const result = await animatedSet(clips[0].source, clips[0].effect, files, signal)
          if (!signal.aborted) setArchive(result)
        }
        return
      }
      let source = next.source
      if (!source) {
        const response = await fetch(next.imageUrl, { signal })
        if (!response.ok) throw new Error('Sticker unavailable')
        source = await response.blob()
      }
      const animation = await animateSticker(source, next.effect, signal)
      if (!signal.aborted) setClips(items => items.map(item => item === next ? { ...item, source, animation } : item))
    }
    render().catch(() => {
      if (signal.aborted) return
      if (next) setClips(items => items.map(item => item === next ? { ...item, failed: true } : item))
      setFailed(true)
    })
    return () => controller.abort()
  }, [clips])

  function change(effect?: Effect) {
    setArchive(undefined)
    setFailed(false)
    setClips(items => items.map((item, i) => {
      if (effect && selected === i) return { ...item, effect, animation: undefined, failed: false }
      return item.failed ? { ...item, failed: false } : item
    }))
  }

  return (
    <section className="mx-auto grid w-full max-w-2xl gap-4 text-center">
      <h2 className="heading text-2xl">{t('Animated stickers', '動態貼圖', 'アニメーションスタンプ', 'สติกเกอร์เคลื่อนไหว')}</h2>
      <div className="grid gap-3 sm:grid-cols-2 sm:items-center">
        <div className="grid h-[min(32svh,270px)] place-items-center rounded-2xl bg-[#fff1c9]">
          <Image src={preview || clip.imageUrl} width={320} height={270} unoptimized
            alt={clip.textContent || reactionLabel(t, clip.emotion)}
            className="size-full min-h-0 object-contain" />
        </div>
        <div className="grid grid-cols-4 gap-1 sm:gap-2">
          {clips.map((item, i) => (
            <button key={i} type="button" aria-pressed={i === selected}
              aria-label={t(`Sticker ${i + 1}`, `貼圖 ${i + 1}`, `スタンプ ${i + 1}`, `สติกเกอร์ ${i + 1}`)}
              onClick={() => select(i)}
              className="aspect-square rounded-xl border-2 border-transparent p-1 hover:bg-amber-50 aria-pressed:border-current aria-pressed:bg-amber-100">
              <Image src={item.imageUrl} width={80} height={80} alt="" unoptimized className="size-full object-contain" />
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1">
        {motionChoices.map(([id, label]) => (
          <button key={id} type="button" className="min-h-11 rounded-full px-3 font-bold hover:bg-amber-50 aria-pressed:bg-[#ffe69d]"
            aria-pressed={clip.effect === id} onClick={() => { if (id !== clip.effect) change(id) }}>{t(...label)}</button>
        ))}
      </div>
      <div className="send-actions">
        <button className="quiet-action" type="button" disabled={!preview} onClick={playAgain}>
          <Icon name="retry" size={18} />{t('Replay', '重播', 'もう一度見る', 'เล่นอีกครั้ง')}
        </button>
        {preview && <a className="quiet-action" href={preview} download={getStickerFilename(selected)}>
          {t('Save animation', '儲存動畫', 'アニメを保存', 'บันทึกภาพเคลื่อนไหว')}
        </a>}
        {zip && <a className="action" href={zip} download="animated-line.zip">
          {t('Animated LINE ZIP', 'LINE 動態貼圖 ZIP', 'LINEアニメーションZIP', 'ZIP สติกเกอร์เคลื่อนไหว LINE')}
        </a>}
      </div>
      {failed ? <div role="alert">
        <p>{t('Couldn’t finish the animations. Retry or reload to refresh the images.',
          '動畫製作失敗。請重試或重新整理頁面以更新圖片。', '作成に失敗しました。再試行するか、ページを再読み込みしてください。', 'สร้างภาพเคลื่อนไหวไม่สำเร็จ ลองอีกครั้งหรือโหลดหน้าใหม่')}</p>
        <button className="quiet-action mt-2" type="button" onClick={() => change()}>{t('Retry', '重試', '再試行', 'ลองอีกครั้ง')}</button>
      </div> : !zip && <p role="status">{t('Drawing…', '製作中…', '作成中…', 'กำลังสร้าง…')} {count}/{clips.length}</p>}
      {zip && <PublishingGuide animated />}
    </section>
  )
}
