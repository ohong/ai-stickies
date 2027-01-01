'use client'

import { useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { ImageUploader } from '@/app/components/create/image-uploader'
import { ImagePreview } from '@/app/components/create/image-preview'
import { Icon, Mascot } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'
import { useUpload } from '@/src/hooks/use-upload'
import { useSession } from '@/src/hooks/use-session'
import { useGeneration } from '@/src/hooks/use-generation'
import { PackReplies, type PackDetails } from '@/src/components/studio/pack-replies'
import { isLocale } from '@/src/lib/locale'
import { artDirections, featuredDirections } from '@/src/constants/art-directions'
import { LANGUAGES, isValidLanguage } from '@/src/constants/languages'
import { emailSignInMode, storageConfig } from '@/src/lib/config'
import type { Translate } from '@/src/lib/locale'
import type { Language } from '@/src/types'

function photoError(error: string, t: Translate) {
  if (/heic|heif/i.test(error)) return t('Save this photo as a JPG or take a screenshot, then try again.', '請將照片另存成 JPG 或截圖後再試一次。', 'JPGに変換するか、スクリーンショットを撮ってお試しください。')
  if (/file size|too large/i.test(error)) {
    const size = storageConfig.maxUploadSizeMb
    return t(`Choose a photo up to ${size}MB.`, `請選擇 ${size} MB 以內的照片。`, `${size}MB以下の写真を選んでください。`, `เลือกรูปขนาดไม่เกิน ${size} MB`)
  }
  if (/jpg|file type|invalid image/i.test(error)) return t('Choose a readable JPG, PNG, or WebP image.', '請選擇可開啟的 JPG、PNG 或 WebP 圖片。', '開けるJPG、PNG、WebP画像を選んでください。')
  return t('We couldn’t upload your photo. Check your connection and try again.', '照片上傳失敗，請確認網路連線後再試一次。', 'アップロードできませんでした。通信状況を確認して、もう一度お試しください。')
}

export default function CreatePage() {
  const params = useSearchParams()
  const fresh = params.get('new') === '1'
  const initialMedium = artDirections.find(item => item.id === params.get('art'))?.id ?? ''
  const session = useSession()
  return <PhotoPicker key={`${session.sessionId}-${fresh}-${initialMedium}`} session={session} fresh={fresh} initialMedium={initialMedium} />
}

function PhotoPicker({ session, fresh, initialMedium }: { session: ReturnType<typeof useSession>; fresh: boolean; initialMedium: string }) {
  const router = useRouter()
  const { t, locale } = useLocale()
  const [styleDescription, setStyleDescription] = useState('')
  const [medium,setMedium] = useState(initialMedium)
  const style = artDirections.find(item => item.id===medium)
  const details = [style?.instruction,styleDescription.trim()].filter(Boolean).join(' ')
  const styleTooLong = details.length>500
  const [replies, setReplies] = useState<PackDetails>()
  const [personalContext, setPersonalContext] = useState('')
  const [customLanguage, setLanguage] = useState<Language>()
  const language = customLanguage ?? locale
  const { resetsAt, isLoading, error, canGenerate, latestUpload, refresh } = session
  const initial = useMemo(() => !fresh && latestUpload ? {
    id: latestUpload.uploadId, url: latestUpload.previewUrl,
    filename: latestUpload.filename, size: latestUpload.sizeBytes,
  } : null, [fresh, latestUpload])
  const { uploadedImage: photo, isUploading, error: uploadError, uploadFile, clearUpload } = useUpload(initial, refresh)
  const uploadedImage = canGenerate ? photo : null
  const generation = useGeneration(refresh)
  const busy = generation.isGenerating || Boolean(generation.generationId)
  const limited = !canGenerate && !isLoading && !error

  async function generate() {
    if (!uploadedImage || busy || !canGenerate || styleTooLong) return
    const pack = session.checkoutAvailable && isLocale(language) ? replies : undefined
    const result = await generation.generatePreviews(uploadedImage.id, {
      styleDescription: details,
      personalContext: [pack?.personalContext, personalContext.trim()].filter(Boolean).join(' '),
      captions: pack?.captions, language,
    })
    if (result) router.push(`/create/styles?generationId=${result.generationId}`)
  }


  return (
    <main id="main-content" className="studio">
      {busy ? (
        <div role="status" className="mt-14">
          <Mascot pose="draw" size={146} className="painting" />
          <h1>{t('Making your stickers…', '正在畫你的貼圖…', 'スタンプを作っています…')}</h1>
        </div>
      ) : <>
        <h1>{uploadedImage
          ? t('Ready to draw?', '用這張照片嗎？', 'この写真で作りますか？')
          : t('Pick a favorite photo', '選一張喜歡的照片', 'お気に入りの写真を選ぼう')}</h1>
        <p className="lead">{uploadedImage
          ? t('Choose a look for your free portrait. You can add words and share it right away.', '選一種畫風免費試畫，再加上想說的話，就能傳給朋友。', '絵柄を選んで無料の似顔絵を作ろう。すぐに言葉を添えて送れます。', 'เลือกสไตล์วาดรูปฟรี แล้วใส่ข้อความส่งให้เพื่อนได้เลย')
          : t('One photo becomes a free AI portrait and eight replies you can send in LINE.',
            '用一張照片免費畫出專屬角色，做成 8 張日常回覆，傳到 LINE。',
            '写真1枚から無料で似顔絵を作って、8つの返事をLINEで送ろう。', 'เปลี่ยนรูปเดียวให้เป็นภาพวาด AI ฟรี พร้อม 8 ข้อความไว้ส่งใน LINE')}</p>

        {style && !uploadedImage && <p className="mb-4 font-bold">{t('Art style','繪畫風格','イラストの画風')} · {t(...style.label)}</p>}
        {error ? (
          <div className="notice" role="alert">
            <p>{t('We couldn’t connect. Please try again.', '連線失敗，請再試一次。', '接続できませんでした。もう一度お試しください。')}</p>
            <button className="text-link" onClick={refresh}>{t('Try again', '再試一次', 'もう一度試す')}</button>
          </div>
        ) : limited ? (
          <div className="notice" role="status">
            {t('You’ve used today’s free previews.', '今天的免費試做次數已用完。', '本日の無料お試し回数に達しました。')}{' '}
            {resetsAt && t(`Try again after ${new Date(resetsAt).toLocaleString(locale)}.`, `請在 ${new Date(resetsAt).toLocaleString(locale)} 後再試。`, `${new Date(resetsAt).toLocaleString(locale)} 以降にお試しください。`, `ลองอีกครั้งหลัง ${new Date(resetsAt).toLocaleString(locale)}`)}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-5">
              <button type="button" className="text-link" onClick={refresh}>{t('Check again', '再次查看', 'もう一度確認')}</button>
              <Link className="text-link" href="/history">{t('See my stickers', '查看我的貼圖', 'マイスタンプを見る')}</Link>
            </div>
          </div>
        ) : uploadedImage ? (
          <>
            <ImagePreview key={uploadedImage.id} url={uploadedImage.url} filename={uploadedImage.filename}
              onChange={() => { clearUpload(); generation.clearError() }} />
            <div className="look-samples" role="group" aria-label={t('Featured art styles', '精選畫風', 'おすすめの絵柄', 'สไตล์แนะนำ')}>
              {featuredDirections.map(item => <button type="button" key={item.id}
                aria-pressed={medium === item.id} onClick={() => setMedium(item.id)}>
                <Image unoptimized src={'/art/looks/' + item.id + '.png'} width={92} height={92} alt="" />
                {t(...item.label)}
              </button>)}
            </div>
            <label className="art-direction">
              <span>{t('Art style','繪畫風格','イラストの画風')}</span>
              <select value={medium} onChange={e => setMedium(e.target.value)}>
                <option value="">{t('Surprise me','讓 AI 自由發揮','おまかせ')}</option>
                {artDirections.map(item => <option value={item.id} key={item.id}>{t(...item.label)}</option>)}
              </select>
            </label>
            {styleTooLong && <p role="alert" className="notice">{t('Shorten the drawing details or choose Surprise me.',
              '請縮短畫風描述，或選擇「讓 AI 自由發揮」。','画風の説明を短くするか、「おまかせ」を選んでください。')}</p>}
            <details className="details-panel">
              <summary>
                <span>{t('Add details', '自訂貼圖', 'こだわりを追加')} <span className="font-medium">{t('(optional)', '（選填）', '（任意）')}</span></span>
                <Icon name="down" />
              </summary>
              <div className="inputs">
                <label>{t('Drawing style', '喜歡的畫風', '好きな絵柄')}
                  <input value={styleDescription} maxLength={500} onChange={e => setStyleDescription(e.target.value)}
                    placeholder={t('Soft pinks and colored pencil', '淡粉色、色鉛筆手繪風', '淡いピンクの色えんぴつ画')} />
                </label>
                <label>{t('Something about you', '你的特色或喜好', 'あなたの特徴や好きなもの')}
                  <input value={personalContext} maxLength={475} onChange={e => setPersonalContext(e.target.value)}
                    placeholder={t('I love gardening', '我喜歡種花', 'ガーデニングが大好き')} />
                </label>
                {session.checkoutAvailable ? <>
                  <label>{t('Sticker text language', '貼圖文字語言', 'スタンプの文字の言語')}
                    <select value={language} onChange={e => { if (isValidLanguage(e.target.value)) setLanguage(e.target.value) }}>
                      {Object.values(LANGUAGES).map(lang => <option value={lang.code} key={lang.code} lang={lang.code}>{lang.nativeLabel}</option>)}
                    </select>
                  </label>
                  {isLocale(language) && <PackReplies language={language} onChange={setReplies} />}
                </> : <p className="font-medium">{t('You can add a message after you choose a sticker.', '選好貼圖後，就可以加上文字。', 'スタンプを選んだあとで、ひと言入れられます。')}</p>}
              </div>
            </details>
            {generation.error && <p role="alert" className="notice">
              {generation.error === 'DAILY_BUDGET'
                ? t('All free portraits have been claimed today. Try again at midnight UTC or use the free cutout editor.', '今天的免費試畫額度已滿。台灣時間早上 8 點會開放新額度，也可以先用免費去背。', '本日の無料枠がいっぱいです。日本時間の午前9時に再開します。切り抜きは今すぐ使えます。', 'วันนี้มีผู้ใช้สิทธิ์วาดภาพฟรีครบแล้ว ลองอีกครั้งตอน 7 โมงเช้าตามเวลาไทย หรือใช้เครื่องมือตัดภาพฟรี')
                : t('We couldn’t start your portrait. Try again or choose another photo.', '無法開始製作，請再試一次或換一張照片。', '作成を開始できませんでした。もう一度試すか、写真を変更してください。', 'เริ่มวาดภาพไม่ได้ ลองอีกครั้งหรือเลือกรูปอื่น')}
            </p>}
            <button className="action action-large" onClick={generate} disabled={isLoading || styleTooLong}>
              <Icon name="sparkle" /> {t('Preview my stickers', '免費試做貼圖', '無料で作ってみる')}
            </button>
          </>
        ) : (
          <>
            <ImageUploader onUpload={uploadFile} isUploading={isUploading} disabled={isLoading} />
            {uploadError && <p role="alert" className="notice">{photoError(uploadError, t)}</p>}
            <p className="privacy-note"><Icon name="lock" size={18} />
              <Link href="/privacy">{t('Your photo won’t appear in the gallery.', '你的原始照片不會公開。', '元の写真は公開されません。')}</Link>
            </p>
          </>
        )}
        {!isUploading && (!uploadedImage || generation.error) && (
          <Link className="instant-link" href="/create/instant">
            <Icon name="camera" size={25}/>
            <span>{t('Use a photo cutout','直接用照片去背','写真を切り抜いて作る')}
              <small>{t('100 free themes, no upload','100 款免費主題，不用上傳','100種類の無料テーマ、アップロード不要')}</small>
            </span>
            <Icon name="right" size={20}/>
          </Link>
        )}
        {!isUploading && !uploadedImage && (session.signedIn || emailSignInMode() !== 'off') && <div className="mt-5">
          <Link className="text-link" href="/characters">{t('Reuse a saved character', '使用已儲存的角色', '保存したキャラクターを使う', 'ใช้ตัวละครที่บันทึกไว้')}</Link>
        </div>}
        {!isUploading && !uploadedImage && (
          <Link className="sample-link" href="/create/styles?example=garden">
            <Image unoptimized src="/art/portrait.webp" width={50} height={50} alt="" />
            <span>{t('Try this photo instead', '先用範例照片試試', 'サンプル写真で試す')}</span>
            <Icon name="right" size={21} />
          </Link>
        )}
      </>}
    </main>
  )
}
