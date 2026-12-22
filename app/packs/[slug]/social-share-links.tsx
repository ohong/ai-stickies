'use client'

import { useState } from 'react'
import { getShareUrl, getTwitterShareUrl, getLineShareUrl, getWhatsAppShareUrl } from '@/src/lib/utils/share'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { styleLabel } from '@/src/lib/locale'

export function SocialShareLinks({ slug, packName }: { slug: string; packName: string }) {
  const { t } = useLocale()
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle')
  const url = getShareUrl(slug)
  const style = styleLabel(t, packName)
  const text = t(`Take a look at these ${style} stickers made with AI Stickies!`, `看看用 AI Stickies 做的${style}貼圖！`, `AI Stickiesで作った「${style}」のスタンプを見てね！`, `มาดูสติกเกอร์${style}ที่ทำด้วย AI Stickies กัน!`)
  const links = { LINE: getLineShareUrl(url), WhatsApp: getWhatsAppShareUrl(url, text), X: getTwitterShareUrl(url, text) }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopy('copied')
      window.setTimeout(() => setCopy('idle'), 2500)
    } catch { setCopy('manual') }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4">
      <button className="text-link" onClick={copyLink}>
        <Icon name={copy === 'copied' ? 'check' : 'copy'} size={19} />
        {copy === 'copied' ? t('Copied', '已複製', 'コピーしました') : t('Copy link', '複製連結', 'リンクをコピー')}
      </button>
      {Object.entries(links).map(([platform, href]) => (
        <a key={platform} className="text-link" href={href} target="_blank" rel="noopener noreferrer">{platform}</a>
      ))}
      {copy === 'manual' && <label className="w-full">{t('Copy this link', '請複製連結', 'リンクをコピーしてください')}
        <input value={url} className="bg-white rounded-xl p-3 w-full" readOnly onFocus={event => event.target.select()} />
      </label>}
    </div>
  )
}
