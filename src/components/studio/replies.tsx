'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { isLocale, siteLanguages, translator } from '@/src/lib/locale'
import { isValidLanguage, LANGUAGES } from '@/src/constants/languages'
import type { Language } from '@/src/types'
import { download } from '@/src/lib/studio/canvas'
import { creatorSet, renderSticker } from '@/src/lib/studio/line-export'
import { subjectFile, type Design, type Subject } from '@/src/lib/studio/paint'
import { replyPacks, replySet, type ReplyOptions, type ReplyPack } from '@/src/lib/studio/themes'
import { LineSheet } from './line-sheet'
import { liffUrl } from '@/src/lib/line-liff'
import { KeepButton, ShareFile } from './share-file'
import { useSticker } from './use-sticker'
import { Swatch, ThemePicker } from './theme-picker'
import { PublishingGuide } from './publishing-guide'

export function CreatorHelp() {
  return <PublishingGuide />
}

function ShareReply({ subject, design }: { subject: Subject; design: Design }) {
  const { t } = useLocale()
  const { file, key, failed } = useSticker(subject, design)
  if (failed)
    return <p role="alert">{t('Try another theme.', '請換個主題再試。', '別のテーマをお試しください。')}</p>
  return <ShareFile key={key} image={file} name={design.caption || 'Sticker'} />
}

function useReplyFiles(subject: Subject, items: Design[]) {
  const key = JSON.stringify(items)
  const [ready, setReady] = useState<{ key: string; subject: Subject; files: File[]; shareable: boolean }>()
  const render = useCallback(
    async (signal?: AbortSignal) => {
      await document.fonts.ready
      const files: File[] = []
      for (const design of JSON.parse(key) as Design[]) {
        signal?.throwIfAborted()
        const blob = await renderSticker(subject, design)
        files.push(new File([blob], 'AI-Stickies-0' + (files.length + 1) + '.png', { type: 'image/png' }))
      }
      return files
    },
    [subject, key]
  )

  // Mobile share sheets need a fresh user gesture. Prepare all files before the tap.
  useEffect(() => {
    if (typeof navigator.share !== 'function' || !navigator.canShare) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const files = await render(controller.signal)
        if (!controller.signal.aborted) setReady({ key, subject, files, shareable: navigator.canShare({ files }) })
      } catch {
        // Keep ZIP and album actions available when multi-file sharing is unsupported.
      }
    }, 170)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [render, key, subject])

  const current = ready?.subject === subject && ready.key === key ? ready : undefined
  return {
    shareable: current?.shareable ? current.files : undefined,
    renderFiles: () => (current ? Promise.resolve(current.files) : render()),
  }
}

export function useReplyDraft(initial: ReplyOptions = {}) {
  const [language, setLanguage] = useState<Language>()
  const [pack, setPack] = useState<ReplyPack>(initial.replyPack ?? 'daily')
  const [nickname, setNickname] = useState('')
  const [drafts, setDrafts] = useState<Record<string, Record<number, Design>>>({})
  return { initial, language, setLanguage, pack, setPack, nickname, setNickname, drafts, setDrafts }
}

export function Replies({
  draft,
  subject,
  onPick,
  close,
}: {
  draft: ReturnType<typeof useReplyDraft>
  subject: Subject
  onPick: (design: Design) => void
  close: () => void
}) {
  const { locale, t } = useLocale()
  const { initial, setLanguage, pack, setPack, nickname, setNickname, drafts, setDrafts } = draft
  const savedLanguage = initial.language && isValidLanguage(initial.language) ? initial.language : locale
  const manual = isLocale(savedLanguage) ? undefined : savedLanguage
  const language = draft.language ?? savedLanguage
  const saved = language === savedLanguage && pack === (initial.replyPack ?? 'daily') ? initial.captions : undefined
  const draftKey = language + '/' + pack
  const personal = pack === 'family' || pack === 'home' || pack === 'birthdays'
  const name = personal ? nickname.trim() : ''
  const items = replySet(isLocale(language) ? translator(language) : () => '', pack).map<Design>(([theme, fallback], i) => {
    const caption = saved?.[i] ?? fallback
    const separator = language === 'ja' || language.startsWith('zh') ? '、' : language === 'th' || language === 'ko' ? ' ' : ', '
    const greeting = name && caption ? name + separator + caption : caption
    return drafts[draftKey]?.[i] ?? { theme, caption: greeting.length <= 40 ? greeting : caption }
  })
  const [index, setIndex] = useState<number>()
  const [busy, setBusy] = useState<'share' | 'zip'>()
  const [error, setError] = useState(false)
  const [shareFailed, setShareFailed] = useState(false)
  const { shareable, renderFiles } = useReplyFiles(subject, items)
  const [version, bump] = useState(0)
  const current = index === undefined ? undefined : items[index]
  const folder = t(...replyPacks[pack])
  function edit(next: Design) {
    if (index === undefined) return
    setDrafts({ ...drafts, [draftKey]: { ...drafts[draftKey], [index]: next } })
    bump(v => v + 1)
    setShareFailed(false)
    setError(false)
  }
  async function share() {
    if (!shareable || busy) return
    setBusy('share')
    setShareFailed(false)
    try {
      await navigator.share({ files: shareable })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShareFailed(true)
    } finally {
      setBusy(undefined)
    }
  }
  async function saveSet() {
    if (busy) return
    setBusy('zip')
    setError(false)
    try {
      download(await creatorSet(await renderFiles()), 'AI-Stickies-LINE-8.zip')
    } catch {
      setError(true)
    } finally {
      setBusy(undefined)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={v => {
        if (!v && !busy) close()
      }}
    >
      <DialogContent className="reply-dialog sm:max-w-2xl">
        <DialogTitle className="heading">
          {t('8 replies for LINE', '8 張 LINE 貼圖', 'LINEで使える8つの返事')}
        </DialogTitle>
        <DialogDescription className="text-base">
          {t(
            'One photo, eight designs. Tap one to change the words or theme.',
            '同一張照片，八種設計。點貼圖就能改文字或主題。',
            '1枚の写真から8種類に。タップして言葉やテーマを変えられます。'
          )}
        </DialogDescription>
        <fieldset disabled={!!busy}>
          <label className="reply-language">
            {t('Reply language', '貼圖語言', 'スタンプの言語')}
            <select
              value={language}
              onChange={e => {
                if (isValidLanguage(e.target.value)) setLanguage(e.target.value)
                setIndex(undefined)
                setShareFailed(false)
                setError(false)
              }}
            >
              {Object.entries(siteLanguages).map(([id, label]) => (
                <option key={id} value={id} lang={id}>
                  {label}
                </option>
              ))}
              {manual && <option value={manual} lang={manual}>{LANGUAGES[manual].nativeLabel}</option>}
            </select>
          </label>
          {language === manual && (
            <p className="mt-2 text-center text-sm">
              {t('Tap a sticker to write your own caption. Blank stickers stay wordless.',
                '點選貼圖即可輸入自己的文字，留空就不加字。',
                'スタンプをタップして言葉を入力してください。空欄なら文字なしになります。',
                'แตะสติกเกอร์เพื่อใส่ข้อความเอง เว้นว่างไว้หากไม่ต้องการข้อความ')}
            </p>
          )}
          <div
            className="choice-pills reply-packs"
            role="group"
            aria-label={t('Reply sets', '回覆情境', 'セットを選ぶ')}
          >
            {(Object.keys(replyPacks) as ReplyPack[]).map(id => (
              <button
                key={id}
                type="button"
                aria-label={t(...replyPacks[id])}
                aria-pressed={pack === id}
                onClick={() => {
                  setPack(id)
                  setIndex(undefined)
                  setError(false)
                }}
              >
                {id === 'daily' ? t('Daily', '日常', '毎日') : t(...replyPacks[id])}
              </button>
            ))}
          </div>
          {personal && (
            <label className="reply-language mb-3">
              {t('Nickname (optional)', '暱稱（選填）', 'ニックネーム（任意）', 'ชื่อเล่น (ไม่บังคับ)')}
              <input
                className="studio-field max-w-40"
                maxLength={8}
                value={nickname}
                onChange={e => {
                  setNickname(e.target.value)
                  bump(v => v + 1)
                }}
              />
            </label>
          )}
          <div className="reply-grid">
            {items.map((item, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === index}
                aria-label={t('Reply ' + (i + 1), '貼圖 ' + (i + 1), '返事 ' + (i + 1), 'สติกเกอร์ ' + (i + 1)) + ' ' + item.caption}
                onClick={() => setIndex(i === index ? undefined : i)}
              >
                <Swatch subject={subject} design={item} />
              </button>
            ))}
          </div>
          {current && (
            <div className="reply-edits">
              <input
                type="text"
                className="studio-field"
                maxLength={40}
                value={current.caption}
                aria-label={t('Reply text', '回覆文字', '返事の言葉')}
                onChange={e => edit({ ...current, caption: e.target.value, suggested: false })}
              />
              <ThemePicker subject={subject} design={current} change={edit} />
              <ShareReply subject={subject} design={current} />
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  onPick(current)
                  close()
                }}
              >
                {t('Use just this one', '只用這一張', 'この1枚を使う')} <Icon name="right" size={18} />
              </button>
            </div>
          )}
          <div className="send-actions mt-5 items-center">
            <LineSheet key={JSON.stringify(items)} getImages={renderFiles} />
            {shareable && (
              <button type="button" className={liffUrl ? 'quiet-action' : 'action share-action'} onClick={share}>
                <Icon name="share" />
                {t('Share all 8', '分享 8 張', '8枚を共有')}
              </button>
            )}
            <button type="button" className={shareable || liffUrl ? 'quiet-action' : 'action'} onClick={saveSet}>
              <Icon name="download" />
              {busy === 'zip' ? t('Packing…', '打包中…', '準備中…') : t('LINE ZIP', '下載 LINE ZIP', 'LINE用ZIP')}
            </button>
            <KeepButton
              key={draftKey + version}
              folder={folder}
              getItems={async () => {
                const subjectImage = await subjectFile(subject)
                const files = await renderFiles()
                return items.map((design, i) => ({
                  name: design.caption || folder,
                  file: files[i],
                  design,
                  subject: subjectImage,
                }))
              }}
            />
          </div>
        </fieldset>
        {shareFailed && (
          <p role="alert">
            {t('Try sharing one reply at a time.', '請試試一次分享一張。', '1枚ずつ共有してみてください。')}
          </p>
        )}
        {error && (
          <p role="alert">
            {t(
              'Couldn’t make the ZIP. Please try again.',
              '無法打包，請再試一次。',
              'ZIPを作成できませんでした。再度お試しください。'
            )}
          </p>
        )}
        <CreatorHelp />
      </DialogContent>
    </Dialog>
  )
}
