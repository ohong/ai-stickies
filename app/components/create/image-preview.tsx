'use client'

import Image from 'next/image'
import { useState } from 'react'
import { Icon } from '../brand'
import { useLocale } from '../locale-provider'

export function ImagePreview({ url, filename, onChange }: { url: string; filename: string; onChange: () => void }) {
  const { t } = useLocale()
  const [failed, setFailed] = useState(false)
  return (
    <div className="chosen-photo">
      {failed
        ? <p className="text-destructive">{t('This photo could not be displayed. Try another one.', '無法顯示這張照片，請換一張。', 'この写真は表示できません。別の写真を選んでください。')}</p>
        : <Image src={url} width={480} height={480} unoptimized onError={() => setFailed(true)}
            alt={t('Your photo', '你的照片', '選んだ写真')} className="object-contain" />}
      <span className="max-w-full truncate text-sm text-muted-foreground">{filename}</span>
      <button type="button" className="text-link" onClick={onChange}>
        <Icon name="retry" size={19} /> {t('Change photo', '換一張照片', '写真を変える')}
      </button>
    </div>
  )
}
