import { loadPackFiles, packArchive, zipResponse } from '@/src/lib/services/export/archive.service'
/**
 * Platform-specific Export API
 * GET /api/packs/{packId}/export/{platform}
 *
 * Downloads a ZIP of stickers processed for the specified platform.
 */

import { NextRequest, NextResponse } from 'next/server'
import { PLATFORMS, type Platform } from '@/src/constants/platform-specs'
import { exportForPlatform } from '@/src/lib/services/export'
import {
  AuthorizationError,
  requirePackAccess,
} from '@/src/lib/services/authorization.service'
import type { Sticker, StickerPack, Generation } from '@/src/types/database'

interface PackWithRelations extends StickerPack {
  stickers: Sticker[]
  generations: Generation
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ packId: string; platform: string }> }
): Promise<NextResponse> {
  try {
    const { packId, platform: platformParam } = await params

    // Validate platform
    if (!PLATFORMS.includes(platformParam as Platform)) {
      return NextResponse.json(
        { error: `Invalid platform. Must be one of: ${PLATFORMS.join(', ')}` },
        { status: 400 }
      )
    }

    const platform = platformParam as Platform



    const { pack } = await requirePackAccess<PackWithRelations>(
      packId,
      `
        *,
        stickers (*),
        generations!inner (*)
      `
    )

    if (platform === 'line') return zipResponse(await packArchive(pack, true), pack.style_name + '-line.zip')
    const validStickers = await loadPackFiles(pack)

    // Process and create ZIP
    const zipBuffer = await exportForPlatform(platform, validStickers, pack.style_name)

    // Return as download
    const filename = `${pack.style_name.replace(/\s+/g, '-').toLowerCase()}-${platform}-stickers.zip`

    return zipResponse(zipBuffer,filename)
  } catch (error) {
    console.error('Platform export error:', error)
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Export failed' },
      { status: 500 }
    )
  }
}
