'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Icon } from '@/app/components/brand'
import { useAvailability } from '@/app/components/availability'
import { useLocale } from '@/app/components/locale-provider'
import { Camera } from '@/src/components/studio/camera'
import { CutoutDialog, type PhotoCut } from '@/src/components/studio/cutout-dialog'
import { StickerEditor } from '@/src/components/studio/editor'
import { decode, PhotoSizeError } from '@/src/lib/studio/canvas'
import { getCutout, getSticker } from '@/src/lib/studio/collection'
import { initialCut } from '@/src/lib/studio/cutout'
import type { Design } from '@/src/lib/studio/paint'
import { demoDesign, themeById, type Words } from '@/src/lib/studio/themes'
import '@/src/components/studio/editor.css'
import './instant.css'

const samples: Record<string, Words> = {
  portrait: ['Garden selfie', '花園自拍', '庭で自撮り'],
  dog: ['Puppy', '小狗', '子犬'],
  dumplings: ['Dumplings', '小籠包', '小籠包'],
  cat: ['Cat', '貓咪', '猫'],
}

async function fromAlbum(id: string) {
  const item = await getSticker(id)
  if (!item) throw new Error('Missing sticker')
  const image = await decode(item.cutoutId ? await getCutout(item.cutoutId) : item.file)
  return { cut: initialCut(image, false), design: item.design }
}

async function loadSample(id: string) {
  const response = await fetch('/art/' + id + '.webp')
  if (!response.ok) throw new Error('Missing sample')
  return initialCut(await decode(await response.blob()), id === 'portrait')
}

function Maker({ sample, restore, theme }: { sample: string; restore: string; theme: string }) {
  const { t } = useLocale()
  const query = useSearchParams()
  const { portraits } = useAvailability()
  const [state, setState] = useState<'loading' | 'error' | 'large' | 'pixels' | 'idle'>(
    sample || restore ? 'loading' : 'idle'
  )
  const [photo, setPhoto] = useState<PhotoCut>()
  const [replacing, setReplacing] = useState(false)
  const [initial, setInitial] = useState(true)
  const [design, change] = useState<Design>(() => demoDesign(t, query.get('reply'), theme))
  const [portrait, setPortrait] = useState(true)
  const [camera, setCamera] = useState(false)
  const [adjust, setAdjust] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!restore && !sample) return
    let active = true
    async function load() {
      if (restore) {
        const result = await fromAlbum(restore)
        if (!active) return
        setPhoto(result.cut)
        change(result.design ?? { theme: '', caption: '' })
      } else {
        const cut = await loadSample(sample)
        if (!active) return
        setPhoto(cut)
      }
      setState('idle')
    }
    void load().catch(() => {
      if (active) setState('error')
    })
    return () => {
      active = false
    }
  }, [sample, restore])

  async function choose(file: File | HTMLCanvasElement | string): Promise<void> {
    setCamera(false)
    setState('loading')
    try {
      if (file instanceof File && file.size > 20 * 1024 ** 2) {
        setState('large')
        return
      }
      if (file instanceof File && !/^image\/(jpeg|jpg|png|webp|avif|heic|heif)$/i.test(file.type))
        throw new Error('Invalid photo')
      if (typeof file === 'string') {
        setPhoto(await loadSample(file))
      } else {
        const canvas = file instanceof File ? await decode(file) : file
        await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
        setPhoto(initialCut(canvas, portrait))
      }
      setInitial(false)
      setReplacing(false)
      setState('idle')
    } catch (error) {
      setState(error instanceof PhotoSizeError ? 'pixels' : 'error')
    }
  }

  return (
    <main id="main-content" className="studio styles instant">
      <input
        type="file"
        ref={picker}
        className="hidden"
        accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
        aria-label={t('Photo library', '照片圖庫', '写真ライブラリ')}
        onChange={e => {
          const file = e.currentTarget.files?.[0]
          if (file) void choose(file)
          e.currentTarget.value = ''
        }}
      />
      {state === 'loading' ? (
        <div className="py-10" role="status">
          <Image
            src="/art/star-draw.webp"
            alt=""
            width={155}
            height={155}
            className="mx-auto painting mb-4"
            unoptimized
          />
          <h1>{t('Cutting out your sticker…', '正在幫你去背…', '切り抜いています…')}</h1>
        </div>
      ) : photo && !replacing ? (
        <>
          <h1>{t('Make it yours', '做出你的風格', '自分らしくアレンジ')}</h1>
          <div className="editor-tools">
            <button
              type="button"
              className="studio-tool"
              onClick={() => {
                setReplacing(true)
                if (sample) setInitial(false)
              }}
            >
              <Icon name="photo" size={18} />
              {t('Change photo', '換照片', '写真を変更')}
            </button>
            <button type="button" className="studio-tool" onClick={() => setAdjust(true)}>
              <Icon name="eraser" size={18} />
              {t('Adjust cutout', '調整去背', '切り抜きを調整')}
            </button>
          </div>
          {photo.mode === 'oval' && (
            <p className="send-hint mb-2">
              {t(
                'Using an oval crop. Adjust the cutout to change it.',
                '目前使用橢圓裁切，可點「調整去背」更改。',
                '楕円形に切り抜きました。「切り抜きを調整」で変更できます。'
              )}
            </p>
          )}
          <StickerEditor
            initialSet={initial && !!sample && query.get('set') === '1'}
            subject={photo.subject}
            name={t('Sticker', '貼圖', 'スタンプ')}
            design={design}
            change={change}
          />
          {adjust && (
            <CutoutDialog
              saved={!!restore && initial}
              value={photo}
              save={value => {
                setPhoto(value)
                setAdjust(false)
              }}
              close={() => setAdjust(false)}
            />
          )}
          <Link href="/collection" className="text-link mt-6">
            <Icon name="album" size={18} />
            {t('My album', '我的相簿', 'マイアルバム')}
          </Link>
        </>
      ) : (
        <>
          <h1>{t('Photo to sticker', '用照片做貼圖', '写真をスタンプに')}</h1>
          {photo && (
            <button
              type="button"
              className="text-link mb-3"
              onClick={() => {
                setState('idle')
                setReplacing(false)
              }}
            >
              <Icon name="left" size={18} />
              {t('Back to my sticker', '回到我的貼圖', '編集に戻る')}
            </button>
          )}
          <p className="lead">
            {t(
              'Choose a photo with the subject in the middle. We’ll cut it out right on your device.',
              '選一張主角在正中間的照片，直接在裝置上去背。',
              '主役が真ん中に写った写真を選んでください。端末内で切り抜きます。'
            )}
          </p>
          <div
            className="instant-picker"
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault()
              if (e.dataTransfer.files[0]) void choose(e.dataTransfer.files[0])
            }}
          >
            <div className="instant-collage" aria-hidden="true">
              {['dumplings', 'star-photo', 'dog'].map(name => (
                <Image key={name} src={'/art/' + name + '.webp'} width={126} height={126} alt="" unoptimized />
              ))}
            </div>
            <div
              className="choice-pills mb-4"
              role="group"
              aria-label={t('Photo subject', '照片主角', '写真の主役')}
            >
              <button type="button" aria-pressed={portrait} onClick={() => setPortrait(true)}>
                {t('People', '人物', '人物')}
              </button>
              <button type="button" aria-pressed={!portrait} onClick={() => setPortrait(false)}>
                {t('Pets & objects', '毛孩與物品', 'ペット・モノ')}
              </button>
            </div>
            <div className="send-actions">
              <button type="button" className="action" onClick={() => picker.current?.click()}>
                <Icon name="photo" />
                {t('Choose photo', '選照片', '写真を選ぶ')}
              </button>
              <button type="button" className="quiet-action" onClick={() => setCamera(true)}>
                <Icon name="camera" />
                {t('Camera', '拍照', 'カメラ')}
              </button>
            </div>
          </div>
          {state === 'large' && (
            <p role="alert" className="notice">
              {t('Choose a photo up to 20 MB.', '請選 20 MB 以內的照片。', '20 MB以下の写真を選んでください。')}
            </p>
          )}
          {state === 'pixels' && (
            <p role="alert" className="notice">
              {t(
                'Choose a smaller photo, up to 80 megapixels.',
                '請選 8,000 萬畫素以內的照片。',
                '8,000万画素以下の写真を選んでください。'
              )}
            </p>
          )}
          {state === 'error' && (
            <p role="alert" className="notice">
              {t(
                'We couldn’t open that photo. Try a JPG, PNG or WebP file.',
                '無法開啟，請試試 JPG、PNG 或 WebP 照片。',
                '読み込めませんでした。JPG、PNG、WebPでお試しください。'
              )}
            </p>
          )}
          <h2 className="heading mt-7 text-2xl">{t('Try a sample', '試試範例照片', 'サンプルで試す')}</h2>
          <div className="instant-samples">
            {Object.entries(samples).map(([id, name]) => (
              <Link
                key={id}
                href={'/create/instant?sample=' + id + '&theme=' + theme}
                onClick={event => {
                  if (!photo || event.metaKey || event.ctrlKey || event.shiftKey) return
                  event.preventDefault()
                  void choose(id)
                }}
              >
                <Image alt={t(...name)} width={90} height={90} src={'/art/' + id + '.webp'} unoptimized />
              </Link>
            ))}
          </div>
          {camera && (
            <Camera
              take={choose}
              close={() => setCamera(false)}
              fallback={() => {
                setCamera(false)
                picker.current?.click()
              }}
            />
          )}
        </>
      )}
      {portraits && state !== 'loading' && (
        <div className="pack-offer">
          {t('Want an illustrated version?', '也想試試手繪風？', 'イラストにもしてみる？')}{' '}
          <Link href="/create?new=1" className="text-link">
            {t('Try a free AI portrait', '免費試畫 AI 角色', 'AI似顔絵を無料で試す', 'ลองวาดภาพด้วย AI ฟรี')}
          </Link>
        </div>
      )}
    </main>
  )
}

function Instant() {
  const query = useSearchParams()
  const key = query.get('sample') ?? ''
  const theme = themeById(query.get('theme') ?? '')?.id ?? 'love-letter'
  return (
    <Maker
      key={query.toString()}
      sample={Object.hasOwn(samples, key) ? key : ''}
      restore={query.get('edit') ?? ''}
      theme={theme}
    />
  )
}

export default function InstantPage() {
  return (
    <Suspense>
      <Instant />
    </Suspense>
  )
}
