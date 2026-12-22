'use client'

import { useLocale } from '@/app/components/locale-provider'

export function PublishingGuide({ animated = false }: { animated?: boolean }) {
  const { t } = useLocale()
  return (
    <p className="creator-help">
      <a
        href={'/publish?path=' + (animated ? 'animated' : 'market')}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t(
          'How to add this set to LINE',
          '如何將這組貼圖加入 LINE',
          'このセットをLINEに追加する方法',
          'วิธีเพิ่มชุดนี้ใน LINE'
        )}
      </a>{' '}
      {t('Opens in a new tab.', '在新分頁開啟。', '新しいタブで開きます。', 'เปิดในแท็บใหม่')}
    </p>
  )
}
