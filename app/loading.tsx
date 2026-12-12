'use client'

import { useLocale } from './components/locale-provider'
import { Mascot } from './components/brand'

export default function Loading() {
  const { t } = useLocale()
  return (
    <div role="status" className="py-[24svh] text-center text-lg">
      <Mascot pose="draw" size={92} className="mb-4" />
      {t('Loading…', '載入中…', '読み込み中…')}
    </div>
  )
}
