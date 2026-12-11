import { describe, expect, it } from 'vitest'
import { generateSimplePackPrompts } from '../../lib/services/prompt.service'
import type { Language } from '../../types'

const languages: Language[] = ['en', 'ja', 'zh-TW', 'zh-CN', 'th', 'id', 'ko']

describe('default reaction pack', () => {
  it.each(languages)('covers everyday replies and wordless reactions in %s', (language) => {
    const pack = generateSimplePackPrompts({
      style: 'chibi',
      characterDescription: 'reference character',
      count: 10,
      language,
    })

    expect(pack.slice(0, 4).map(sticker => sticker.emotion))
      .toEqual(['ok', 'thanks', 'on-my-way', 'sorry'])
    expect(pack.slice(0, 4).every(sticker => sticker.hasText && sticker.textContent)).toBe(true)
    expect(pack.slice(4).every(sticker => !sticker.hasText && sticker.textContent === null)).toBe(true)
    expect(new Set(pack.map(sticker => sticker.scene)).size).toBe(10)
  })

  it('keeps Japanese acknowledgments in the selected language', () => {
    const pack = generateSimplePackPrompts({
      style: 'chibi',
      characterDescription: 'reference character',
      count: 10,
      language: 'ja',
    })

    expect(pack.slice(0, 4).map(sticker => sticker.textContent))
      .toEqual(['了解！', 'ありがとう！', '今向かってる！', 'ごめん！'])
  })
})
