'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { PLATFORMS, PLATFORM_SPECS, type Platform } from '@/src/constants/platform-specs'
import { styleLabel } from '@/src/lib/locale'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'

interface PlatformExportModalProps {
  isOpen: boolean
  onClose: () => void
  packs: { id: string; styleName: string }[]
  onExport: (platform: Platform, packId: string) => void
  isExporting?: boolean
  exportingPlatform?: Platform | null
  error: string | null
}

export function PlatformExportModal({
  isOpen, onClose, onExport, isExporting, exportingPlatform, packs, error,
}: PlatformExportModalProps) {
  const { t } = useLocale()
  const [platform, setPlatform] = useState<Platform>('whatsapp')
  const [packId, setPackId] = useState(packs[0]?.id)
  const name = PLATFORM_SPECS[platform].name
  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent>
        <DialogHeader className="pr-9">
          <DialogTitle>{t('Export for other apps', '匯出至其他應用程式', '他のアプリ用に書き出す')}</DialogTitle>
          <DialogDescription>
            {t('Choose an app to download the right size images in a ZIP file.', '選擇應用程式，下載符合尺寸的 ZIP 圖檔。', 'アプリに合ったサイズの画像をZIPで保存できます。')}
          </DialogDescription>
        </DialogHeader>
        <label>{t('Sticker pack', '貼圖組', 'スタンプセット')}
          <select className="ml-2 rounded-xl bg-white p-3 border" value={packId} disabled={isExporting} onChange={e => setPackId(e.target.value)}>
            {packs.map(pack => <option value={pack.id} key={pack.id}>{styleLabel(t, pack.styleName)}</option>)}
          </select>
        </label>
        <div className="grid gap-2">
          {PLATFORMS.map(id => {
            const option = PLATFORM_SPECS[id]
            const { width, height, format } = option.sticker
            return (
              <label key={id} className="flex items-center gap-3 p-3 rounded-xl border cursor-pointer has-checked:bg-secondary">
                <input type="radio" name="platform" value={id} checked={platform === id} onChange={() => setPlatform(id)} disabled={isExporting} className="size-5" />
                <span className="font-bold">{option.name}</span>
                <span className="text-sm text-muted-foreground ml-auto">{format.toUpperCase()} · {width}×{height}</span>
              </label>
            )
          })}
        </div>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <button className="action" disabled={isExporting} onClick={() => onExport(platform, packId)}>
          <Icon name={platform === 'line' ? 'right' : 'download'} />
          {exportingPlatform ? t('Preparing ZIP…', '打包中…', 'ZIPを作成中…') : platform === 'line'
            ? t('Choose stickers', '選擇貼圖', 'スタンプを選ぶ', 'เลือกสติกเกอร์') : t(`Download for ${name}`, `下載 ${name} 圖檔`, `${name}用に保存`, `ดาวน์โหลดสำหรับ ${name}`)}
        </button>
      </DialogContent>
    </Dialog>
  )
}
