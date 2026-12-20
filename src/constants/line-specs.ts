/**
 * LINE Sticker Marketplace specifications
 * https://creator.line.me/en/guideline/sticker/
 */
export const LINE_SPECS = {
  sticker: {
    maxWidth: 370,
    maxHeight: 320,
    maxSizeKB: 1000, // 1MB per official guidelines
    format: 'png' as const,
    marginPx: 10, // Required margin between content and image edge
  },
  main: {
    width: 240,
    height: 240,
    maxSizeKB: 1000,
    format: 'png' as const,
  },
  tab: {
    width: 96,
    height: 74,
    maxSizeKB: 1000,
    format: 'png' as const,
  },
  pack: {
    minStickers: 8,
    maxStickers: 40,
    counts: [8, 16, 24, 32, 40],
  },
} as const

export function isLineCount(count: number) {
  return LINE_SPECS.pack.counts.some(size => size === count)
}

export type LineAssetType = 'sticker' | 'main' | 'tab'

/**
 * Generate LINE sticker filenames
 */
export function getStickerFilename(index: number): string {
  // 1-indexed, zero-padded to 2 digits
  return `${String(index + 1).padStart(2, '0')}.png`
}

/**
 * Get all required filenames for a pack
 */
export function getPackFilenames(stickerCount: number): string[] {
  const filenames = ['main.png', 'tab.png']
  for (let i = 0; i < stickerCount; i++) {
    filenames.push(getStickerFilename(i))
  }
  return filenames
}
