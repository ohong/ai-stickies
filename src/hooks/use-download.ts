'use client'

import { useState, useCallback, useEffect } from 'react'
import { readApiError } from '@/src/lib/utils/http'
import type { Platform } from '@/src/constants/platform-specs'

export type ArchiveLink = { href: string; download: string }

export function useDownload() {
  const [currentDownload, setCurrentDownload] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [archive, setArchive] = useState<ArchiveLink>()

  useEffect(() => {
    if (!archive) return
    // WebKit may still be opening the URL when the export dialog closes.
    return () => { window.setTimeout(() => URL.revokeObjectURL(archive.href), 60_000) }
  }, [archive])

  const saveArchive = useCallback(async (name: string, url: string, filename: string, options?: RequestInit) => {
    setCurrentDownload(name)
    setDownloadError(null)
    setArchive(undefined)
    try {
      const response = await (options ? fetch(url, options) : fetch(url))
      if (!response.ok) throw new Error(await readApiError(response, 'Download failed'))
      const blob = await response.blob()
      if (!blob.size || !['application/zip', 'application/octet-stream'].includes(blob.type.split(';')[0])) {
        throw new Error('Invalid archive')
      }

      const link = { href: URL.createObjectURL(blob), download: filename }
      setArchive(link)
      const anchor = Object.assign(document.createElement('a'), link)
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      return true
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Download failed')
      return false
    } finally {
      setCurrentDownload(null)
    }
  }, [])

  const downloadPack = useCallback(async (id: string, name: string, slug?: string) => {
    const url = slug ? `/api/public/packs/${encodeURIComponent(slug)}/download` : `/api/packs/${id}/download`
    await saveArchive(name, url, `${name.replace(/\s+/g, '-').toLowerCase()}-stickers.zip`)
  }, [saveArchive])

  const downloadAll = useCallback(async (generationId: string) => {
    await saveArchive('all packs', `/api/session/download-all?generationId=${encodeURIComponent(generationId)}`, 'ai-stickies-all-packs.zip')
  }, [saveArchive])

  const downloadMarketplaceZip = useCallback((id: string, stickerIds: string[]) =>
    saveArchive('marketplace package', `/api/packs/${id}/export`, 'line-marketplace-stickers.zip', {
      method: 'POST',
      headers: { Accept: 'application/zip', 'Content-Type': 'application/json' },
      body: JSON.stringify({ stickerIds }),
    }), [saveArchive])

  const downloadPlatformExport = useCallback((id: string, name: string, platform: Platform) =>
    saveArchive(`${platform} export`, `/api/packs/${id}/export/${platform}`,
      `${name.replace(/\s+/g, '-').toLowerCase()}-${platform}-stickers.zip`), [saveArchive])

  const clearError = useCallback(() => setDownloadError(null), [])

  return {
    currentDownload, downloadError, archive, isDownloading: currentDownload !== null,
    downloadPack, downloadAll, downloadMarketplaceZip, downloadPlatformExport, clearError,
  }
}
