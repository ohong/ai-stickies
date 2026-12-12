'use client'

import { useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { ArchiveFallback, DownloadPackButton } from '@/src/components/results/download-buttons'
import { StickerModal } from '@/src/components/results/sticker-modal'
import { StickerThumbnail } from '@/src/components/results/sticker-thumbnail'
import { useDownload } from '@/src/hooks/use-download'
import type { PackWithStickers } from '@/src/lib/services/share.service'
import { SocialShareLinks } from './social-share-links'

export function PublicPackView({ pack, slug }: { pack: PackWithStickers; slug: string }) {
  const { t } = useLocale()
  const { archive, isDownloading, downloadPack, downloadError, currentDownload } = useDownload()
  const [selected, setSelected] = useState(-1)
  const sticker = pack.stickers[selected] ?? null

  return (
    <>
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 sm:gap-3 bg-card p-3 sm:p-5 rounded-3xl border">
        {pack.stickers.map((item, index) => (
          <StickerThumbnail key={item.id} imageUrl={item.imageUrl} emotion={item.emotion}
            onClick={() => setSelected(index)} priority={index < 5} />
        ))}
      </div>
      <div className="mt-5 flex flex-col items-center gap-2">
        <DownloadPackButton onDownload={() => downloadPack(pack.id, pack.style_name, slug)}
          isDownloading={isDownloading} currentDownload={currentDownload} packName={pack.style_name} />
        {archive && <ArchiveFallback archive={archive} />}
        {downloadError && <p role="alert">{t('Couldn’t download. Please try again.', '無法下載，請再試一次。', 'ダウンロードできません。もう一度お試しください。')}</p>}
        <SocialShareLinks slug={slug} packName={pack.style_name} />
      </div>
      <StickerModal key={sticker?.id} isOpen={!!sticker} onClose={() => setSelected(-1)} sticker={sticker}
        stickers={pack.stickers} currentIndex={selected} onNavigate={setSelected} />
    </>
  )
}
