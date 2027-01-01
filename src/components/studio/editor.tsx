'use client'

import Image from 'next/image'
import { useState, type ReactNode } from 'react'
import { Icon } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'
import { subjectFile, type Subject, type Design, type Layout } from '@/src/lib/studio/paint'
import { useSticker } from './use-sticker'
import { MotionDialog } from './motion-dialog'
import { palettes, themeById, type Palette, type Words, type ReplyOptions } from '@/src/lib/studio/themes'
import { Replies, useReplyDraft } from './replies'
import { KeepButton, ShareFile, useFileUrl } from './share-file'
import { ThemePicker } from './theme-picker'

export interface StudioControls {
  initialSet?: boolean
  initialReplies?: ReplyOptions
  onReady?: () => void
  design: Design
  change: (design: Design) => void
}

const locations: Record<Layout, Words> = {
  auto: ['Auto', '自動', 'おまかせ'],
  top: ['Top', '上方', '上'],
  bottom: ['Bottom', '下方', '下'],
  label: ['Label', '標籤', 'ラベル'],
}
const inkNames: Record<Palette, Words> = {
  cherry: ['Cherry', '櫻桃', 'さくらんぼ'],
  berry: ['Berry', '莓果', 'ベリー'],
  soda: ['Soda', '汽水', 'ソーダ'],
  peach: ['Peach', '水蜜桃', 'ピーチ'],
  matcha: ['Matcha', '抹茶', '抹茶'],
  violet: ['Violet', '紫羅蘭', 'すみれ'],
  butter: ['Butter', '奶油', 'バター'],
  lagoon: ['Lagoon', '湖水綠', '水色'],
  cocoa: ['Cocoa', '可可', 'ココア'],
  denim: ['Denim', '牛仔藍', 'デニム'],
  rose: ['Rose', '玫瑰', 'ローズ'],
  marine: ['Marine', '深海藍', 'マリン'],
  melon: ['Melon', '哈密瓜', 'メロン'],
  plum: ['Plum', '李子', 'プラム'],
  cloud: ['Cloud', '雲朵', '雲'],
  ink: ['Ink', '墨色', 'インク'],
}

function Details({ design, change }: StudioControls) {
  const { locale, t } = useLocale()
  const theme = themeById(design.theme)
  const palette = design.palette ?? theme?.palette
  return (
    <section className="design-details">
      {theme && (
        <div className="palette-list">
          {(Object.keys(palettes) as Palette[]).map(id => (
            <button
              type="button"
              key={id}
              aria-label={t(...inkNames[id])}
              aria-pressed={palette === id}
              onClick={() => change({ ...design, palette: id })}
            >
              <span
                style={{
                  background: 'linear-gradient(135deg,' + palettes[id][0] + ' 50%,' + palettes[id][1] + ' 50%)',
                }}
              />
            </button>
          ))}
        </div>
      )}
      <div className="choice-pills">
        <button
          type="button"
          aria-pressed={!!design.flip}
          onClick={() => change({ ...design, flip: !design.flip })}
        >
          <Icon name="flip" size={18} />
          {t('Flip', '左右翻轉', '左右反転')}
        </button>
        {theme && (
          <button type="button" onClick={() => change({ ...design, variation: (design.variation ?? 0) + 1 })}>
            <Icon name="retry" size={18} />
            {t('Remix', '換個排法', '配置を変える')}
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          className="studio-field"
          maxLength={22}
          value={design.note ?? ''}
          aria-label={t('Note', '備註', 'メモ')}
          placeholder={t('Place or note', '地點或備註', '場所やメモ')}
          onChange={e => change({ ...design, note: e.target.value })}
        />
        <button
          className="studio-tool shrink-0"
          type="button"
          onClick={() =>
            change({
              ...design,
              note: new Date().toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' }),
            })
          }
        >
          {t('Today’s date', '今天日期', '今日の日付')}
        </button>
      </div>
    </section>
  )
}

function WordsPanel({ design, change }: StudioControls) {
  const { t } = useLocale()
  const edit = (caption: string) => change({ ...design, caption, suggested: false })
  return (
    <section className="design-details">
      <div className="flex gap-2">
        <input
          type="text"
          maxLength={40}
          value={design.caption}
          aria-label={t('Message', '文字', 'メッセージ')}
          className="studio-field"
          placeholder={t('Good morning!', '早安！', 'おはよう！')}
          onChange={e => edit(e.target.value)}
        />
        <button
          type="button"
          className="size-11 shrink-0 grid place-items-center"
          onClick={() => edit('')}
          aria-label={t('Clear message', '清除文字', '文字を消す')}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="choice-pills">
        {[
          t('Love you!', '愛你喔！', '大好き！'),
          t('Thanks!', '謝謝！', 'ありがとう！'),
          t('Good night', '晚安', 'おやすみ'),
        ].map(phrase => (
          <button type="button" key={phrase} onClick={() => edit(phrase)}>
            {phrase}
          </button>
        ))}
      </div>
      {design.caption.trim() && (
        <div className="choice-pills" role="group" aria-label={t('Text position', '文字位置', '文字の位置')}>
          {(Object.keys(locations) as Layout[]).map(place => (
            <button
              type="button"
              key={place}
              aria-pressed={(design.layout ?? 'auto') === place}
              onClick={() => change({ ...design, layout: place })}
            >
              {t(...locations[place])}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export function StickerEditor({
  subject,
  name,
  design,
  change,
  disabled,
  initialSet,
  initialReplies,
  onReady,
  fallback,
}: StudioControls & {
  subject: Subject
  fallback?: ReactNode
  name: string
  disabled?: boolean
}) {
  const { t } = useLocale()
  const [panel, setPanel] = useState<'message' | 'more' | undefined>(design.caption ? 'message' : undefined)
  const [showReplies, setShowReplies] = useState(!!initialSet)
  const draft = useReplyDraft(initialReplies)
  const [dark, setDark] = useState(false)
  const { file, preview, failed, key } = useSticker(subject, design)
  const src = useFileUrl(preview)
  if (failed && fallback) return fallback
  return (
    <div className="sticker-editor">
      <div className="preview-stage" data-dark={dark}>
        {src && (
          <Image
            src={src}
            width={370}
            height={320}
            alt={name}
            className="big-sticker"
            onLoad={onReady}
            unoptimized
          />
        )}
        <button
          type="button"
          className="contrast-toggle"
          onClick={() => setDark(!dark)}
          aria-pressed={dark}
          aria-label={t('Preview on dark background', '預覽深色背景', '暗い背景でプレビュー')}
        />
      </div>
      <fieldset disabled={disabled} className="editor-panel">
        <ThemePicker subject={subject} design={design} change={change} />
        <div className="editor-tools edit-actions">
          <button
            type="button"
            className="studio-tool"
            aria-expanded={panel === 'message'}
            onClick={() => setPanel(panel === 'message' ? undefined : 'message')}
          >
            <Icon name="edit" size={18} />
            {design.caption
              ? t('Edit message', '編輯文字', '文字を編集')
              : t('Add a message', '加上文字', 'ひと言入れる')}
          </button>
          <button
            type="button"
            className="studio-tool"
            aria-expanded={panel === 'more'}
            onClick={() => setPanel(panel === 'more' ? undefined : 'more')}
          >
            <Icon name="colors" size={19} />
            {t('Customize', '調整', 'アレンジ')}
          </button>
          <MotionDialog key={key} file={file} />
        </div>
        {panel === 'message' && <WordsPanel design={design} change={change} />}
        {panel === 'more' && <Details design={design} change={change} />}
        {failed && (
          <p role="alert">
            {t(
              'Couldn’t prepare this design. Try another theme.',
              '無法製作，請試試其他主題。',
              '別のテーマをお試しください。'
            )}
          </p>
        )}
        <ShareFile key={key} image={file} name={name} disabled={disabled} />
        <div className="editor-tools keep-row">
          <button type="button" className="studio-tool make-eight" onClick={() => setShowReplies(true)}>
            <Icon name="sparkle" size={20} />
            {t('Make 8 replies', '一鍵做 8 張', '8枚まとめて作る')}
          </button>
          <KeepButton
            key={key}
            disabled={!file}
            getItems={async () => {
              if (!file) throw new Error('Still rendering')
              return [{ name: design.caption.trim() || name, file, subject: await subjectFile(subject), design }]
            }}
          />
        </div>
        {showReplies && <Replies draft={draft} subject={subject} onPick={change} close={() => setShowReplies(false)} />}
      </fieldset>
    </div>
  )
}
