'use client'

import { Icon } from '@/app/components/brand'
import { useLocale } from '@/app/components/locale-provider'

import type { ArchiveLink } from '@/src/hooks/use-download'

export function ArchiveFallback({ archive }: { archive: ArchiveLink }) {
  const { t } = useLocale()
  return (
    <p role="status" className="text-center">
      {t('Didn’t download?', '沒有開始下載嗎？', 'ダウンロードが始まらない場合は、')}{' '}
      <a className="text-link" {...archive}>{t('Save ZIP again', '再次下載 ZIP', 'ZIPをもう一度保存')}</a>
    </p>
  )
}

interface DownloadProps {
  onDownload: () => void
  isDownloading?: boolean
  currentDownload?: string | null
}

export function DownloadPackButton({ packName, onDownload, isDownloading, currentDownload }: DownloadProps & { packName: string }) {
  const { t } = useLocale()
  return (
    <button className="text-link" onClick={onDownload} disabled={isDownloading}>
      <Icon name="download" size={19} />
      {isDownloading && currentDownload === packName
        ? t('Downloading…', '下載中…', 'ダウンロード中…')
        : t('Download pack', '下載整組', 'セットを保存')}
    </button>
  )
}

export function DownloadAllButton({ onDownload, isDownloading, currentDownload, packCount }: DownloadProps & { packCount: number }) {
  const { t } = useLocale()
  return (
    <button className="quiet-action" onClick={onDownload} disabled={isDownloading || packCount === 0}>
      <Icon name="download" />
      {isDownloading && currentDownload === 'all packs'
        ? t('Preparing ZIP…', '打包中…', 'ZIPを作成中…')
        : t(`Download all (${packCount} packs)`, `下載全部 ${packCount} 組`, `全${packCount}セットを保存`, `ดาวน์โหลดทั้งหมด (${packCount} ชุด)`)}
    </button>
  )
}
