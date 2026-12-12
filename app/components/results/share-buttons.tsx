'use client'

import { useEffect, useRef, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { SocialShareLinks } from '@/app/packs/[slug]/social-share-links'
import { parseApiResponse } from '@/src/lib/utils/http'

interface ShareButtonsProps {
  packId: string
  shareSlug: string | null
  packName: string
  onChange: (slug: string | null) => void
}

export function ShareButtons({ packId, shareSlug, packName, onChange }: ShareButtonsProps) {
  const { t } = useLocale()
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle')
  const [confirming, setConfirming] = useState(false)

  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)

  useEffect(() => {
    if (confirming) cancel.current?.focus()
    else if (wasConfirming.current) trigger.current?.focus()
    wasConfirming.current = confirming
  }, [confirming])

  async function update(publish: boolean) {
    if (state === 'saving') return
    setState('saving')
    try {
      const response = await fetch(`/api/packs/${packId}/share`, { method: publish ? 'POST' : 'DELETE' })
      const data = await parseApiResponse<{ slug?: string }>(response, 'Could not update sharing')
      if (publish && !data.slug) throw new Error('Missing share link')
      onChange(publish ? data.slug! : null)
      setConfirming(false)
      setState('idle')
    } catch { setState('error') }
  }

  return (
    <div className="mt-2 px-3">
      {shareSlug ? (
        <>
          <p className="font-bold">{t('Public in the gallery', '已在作品集公開', 'ギャラリーで公開中')}</p>
          <SocialShareLinks slug={shareSlug} packName={packName} />
          <button ref={trigger} className="text-link" disabled={state === 'saving'} onClick={() => update(false)}>
            {t('Unpublish', '取消公開', '公開をやめる')}
          </button>
        </>
      ) : confirming ? (
        <div className="rounded-2xl bg-secondary p-4">
          <p className="mb-3">{t(
            'Anyone can see and download this whole pack from the gallery. To send just one sticker privately, tap it above.',
            '所有人都能在公開作品集查看並下載整組貼圖。只想私下傳一張嗎？點上方的貼圖即可。',
            '公開すると、誰でもギャラリーでセット全体を閲覧・保存できます。個別に送りたい場合は上のスタンプをタップしてください。'
          )}</p>
          <div className="flex gap-4 flex-wrap">
            <button className="quiet-action" disabled={state === 'saving'} onClick={() => update(true)}>
              {t('Publish to gallery', '公開至作品集', 'ギャラリーに公開')}
            </button>
            <button ref={cancel} className="text-link" disabled={state === 'saving'} onClick={() => { setConfirming(false); setState('idle') }}>
              {t('Cancel', '取消', 'キャンセル')}
            </button>
          </div>
        </div>
      ) : (
        <button ref={trigger} className="text-link" onClick={() => setConfirming(true)}>
          {t('Publish pack', '公開貼圖組', 'セットを公開')}
        </button>
      )}
      {state === 'saving' && <p role="status">{t('Updating…', '更新中…', '更新中…')}</p>}
      {state === 'error' && <p role="alert">{t('Couldn’t confirm your sharing settings. Refresh to check them.', '無法確認分享設定。請重新整理頁面確認。', '公開設定を確認できません。ページを更新してご確認ください。')}</p>}
    </div>
  )
}
