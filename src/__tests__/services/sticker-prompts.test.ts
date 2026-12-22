import { describe, expect, it } from 'vitest'
import { generateSimplePackPrompts } from '../../lib/services/prompt.service'
import { reactionLabel, translator } from '../../lib/locale'
import { reaction } from '../../lib/studio/motion'
import { replyPacks, replySet, type ReplyPack } from '../../lib/studio/themes'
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

it.each([8, 10, 24])('provides %i distinct reactions for a Thai set', count => {
  const prompts = generateSimplePackPrompts({
    style: 'high', characterDescription: 'reference portrait', count, language: 'th',
  })
  expect(prompts).toHaveLength(count)
  expect(new Set(prompts.map(prompt => prompt.scene)).size).toBe(count)
  expect(prompts[1].textContent).toMatch(/[ก-๙]/)
})

it.each(Object.keys(replyPacks) as ReplyPack[])(
  'matches eight distinct %s gestures to the editable caption slots',
  theme => {
    const prompts = generateSimplePackPrompts({
      style: 'high', characterDescription: 'portrait', language: 'th', count: 24,
      personalContext: '[theme:' + theme + '] gardening',
    })
    expect(new Set(prompts.map(prompt => prompt.scene)).size).toBe(24)
    const firstEight = prompts.slice(0, 8)
    expect(new Set(firstEight.map(prompt => reaction(prompt.emotion))).size).toBeGreaterThanOrEqual(5)
    for (const locale of ['en', 'zh-TW', 'ja', 'th'] as const) {
      const t = translator(locale)
      expect(firstEight.map(prompt => reactionLabel(t, prompt.emotion))).toEqual(replySet(t, theme).map(entry => entry[1]))
      expect(prompts.map(prompt => reactionLabel(t, prompt.emotion))).not.toContain(reactionLabel(t))
    }
    for (const prompt of firstEight) {
      expect(prompt.fullPrompt).toContain('gardening')
      expect(prompt.fullPrompt).not.toContain('[theme:')
      expect(prompt.textContent).toBeNull()
    }
  }
)
