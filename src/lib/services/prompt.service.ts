/**
 * Prompt service for generating sticker prompts
 * Uses Fireworks AI LLM for intelligent prompt generation
 */

import { generatePreviewPrompt as fireworksPreviewPrompt, generateStickerPromptsWithRetry } from '../ai/fireworks'
import { getEmotionById } from '../../constants/emotions'
import { artDirections } from '../../constants/art-directions'
import { getStyleConfig, buildStylePrompt } from '../../constants/styles'
import {
  STICKER_BASE_REQUIREMENTS,
  STYLE_PROMPT_ADDITIONS,
  TEXT_EXAMPLES,
} from '../../constants/prompts'
import type { StyleConfig, Language, FidelityLevel, EmotionConfig } from '../../types'
import type { ReplyPack } from '../studio/themes'
import type { StickerPrompt } from '../ai/fireworks'

export interface PreviewPromptInput {
  style: FidelityLevel
  photoDescription: string
  personalContext?: string
}

export interface StickerPackPromptsInput {
  style: FidelityLevel
  characterDescription: string
  language: Language
  personalContext?: string
  count?: number
  customEmotions?: string[] // emotion IDs to use, defaults to mixed selection
}

export interface GeneratedStickerPrompt {
  emotion: string
  emotionEmoji: string
  scene: string
  fullPrompt: string
  hasText: boolean
  textContent: string | null
}

/**
 * Generate a preview prompt for style testing
 * Uses Fireworks LLM for intelligent prompt generation
 */
export async function generatePreviewPrompt(
  input: PreviewPromptInput
): Promise<string> {
  const styleConfig = getStyleConfig(input.style)

  try {
    const prompt = await fireworksPreviewPrompt(
      styleConfig,
      input.photoDescription,
      input.personalContext
    )
    return prompt
  } catch (error) {
    // Fallback to template-based prompt
    console.warn('Fireworks prompt generation failed, using fallback:', error)
    return buildFallbackPreviewPrompt(styleConfig, input.photoDescription, input.personalContext)
  }
}

/**
 * Generate a simple preview prompt without LLM
 * Faster but less creative
 */
export function generateSimplePreviewPrompt(input: PreviewPromptInput): string {
  const styleConfig = getStyleConfig(input.style)
  return buildFallbackPreviewPrompt(styleConfig, input.photoDescription, input.personalContext)
}

/**
 * Generate prompts for a full sticker pack
 * Uses Fireworks LLM for diverse, creative prompts
 */
export async function generateStickerPackPrompts(
  input: StickerPackPromptsInput
): Promise<GeneratedStickerPrompt[]> {
  const styleConfig = getStyleConfig(input.style)
  const count = input.count ?? 8
  const emotions = selectEmotions(count, input.customEmotions)

  try {
    const prompts = await generateStickerPromptsWithRetry({
      styleConfig,
      personalContext: [input.characterDescription, input.personalContext].filter(Boolean).join(', '),
      language: input.language,
      emotionsList: emotions,
    }, 1)

    const templates = generateFallbackPackPrompts(styleConfig, emotions, input.language,
      [input.characterDescription, input.personalContext].filter(Boolean).join(', '))
    return templates.map(template => {
      const candidate = prompts.find(p => p.emotion === template.emotion)
      return candidate ? enrichPrompt(candidate, styleConfig, template) : template
    })
  } catch (error) {
    // Fallback to template-based prompts
    console.warn('Fireworks prompt generation failed, using fallback:', error)
    return generateFallbackPackPrompts(styleConfig, emotions, input.language, [input.characterDescription, input.personalContext].filter(Boolean).join(', '))
  }
}

/**
 * Generate prompts without LLM (faster but less creative)
 */
export function generateSimplePackPrompts(
  input: StickerPackPromptsInput
): GeneratedStickerPrompt[] {
  const styleConfig = getStyleConfig(input.style)
  const count = input.count ?? 8
  const emotions = selectEmotions(count, input.customEmotions)

  const prompts = generateFallbackPackPrompts(
    styleConfig,
    emotions,
    input.language,
    input.characterDescription
  )
  if (!input.customEmotions) {
    for (const [emotion, scene] of extraReactions) {
      if (prompts.length >= count) break
      prompts.push({
        emotion, scene, fullPrompt: buildPackStickerImagePrompt(styleConfig.name, scene, ''),
        emotionEmoji: '', hasText: false, textContent: null,
      })
    }
  }
  const { theme } = portraitContext(input.personalContext)
  if (theme && !input.customEmotions) {
    reactions[theme].slice(0, count).forEach((scene, index) => {
      prompts[index] = {
        emotion: theme + '-' + (index + 1), scene,
        fullPrompt: buildPackStickerImagePrompt(styleConfig.name, scene, input.personalContext ?? ''),
        emotionEmoji: '', hasText: false, textContent: null,
      }
    })
  }
  return prompts
}

// First eight slots follow replySet. Captions are drawn locally, never sent to the image provider.
type Gestures = [string, string, string, string, string, string, string, string]
const reactions: Record<ReplyPack, Gestures> = {
  daily: [
    'waves over a breakfast mug', 'bows with hands over heart', 'flashes a cheerful thumbs up',
    'rushes forward with a bouncing bag', 'pumps a fist in encouragement', 'hugs a red heart',
    'bows apologetically with drooping shoulders', 'dozes against a pillow',
  ],
  family: [
    'peeks out of a blanket at sunrise', 'offers a steaming bowl with a questioning look',
    'holds up a glass of water', 'waves a careful goodbye', 'lifts house keys in triumph',
    'gestures to a phone by the ear', 'hugs a family photo close', 'tucks into a quilt with a sleepy smile',
  ],
  friends: [
    'doubles over laughing', 'raises one skeptical eyebrow', 'offers a snack with a curious tilt',
    'holds out two cinema tickets', 'jumps up with one hand raised', 'dashes forward pointing ahead',
    'cheers with a tiny pennant', 'waves over one shoulder with a grin',
  ],
  work: [
    'gives a polite morning bow', 'nods firmly with a raised thumb', 'examines a folder with a magnifier',
    'raises one finger with an apologetic smile', 'launches a paper plane', 'bows gratefully',
    'claps in admiration', 'waves while carrying a briefcase',
  ],
  love: [
    'offers a sunrise flower', 'rests chin on palm beside a heart', 'makes a finger heart',
    'opens arms for a hug', 'blushes with sparkling eyes', 'sways to music in headphones',
    'clasps hands gratefully over heart', 'blows a kiss beneath a crescent moon',
  ],
  lunar: [
    'raises a glowing red lantern', 'presents two lucky tangerines', 'beams over a gold ingot',
    'extends a red envelope', 'offers a plate of dumplings', 'holds up a plump golden fish',
    'flexes proudly with a peach', 'clasps hands under a wishing star',
  ],
  oshogatsu: [
    'bows beside a miniature kadomatsu', 'presents a New Year postcard with a plum blossom',
    'shields eyes from the first sunrise', 'prays with palms together beside a shrine bell',
    'delights in an unfolded fortune slip', 'stretches a piece of mochi', 'dreams of Mount Fuji',
    'raises a lucky daruma doll',
  ],
  mothers: [
    'presents a pink carnation', 'offers a heart-sealed envelope', 'makes a heart with both hands',
    'peeks from a tulip bouquet', 'serves a cup of tea', 'presents a gold medal',
    'stretches both arms out for a hug', 'holds a keepsake locket to the cheek',
  ],
  birthdays: [
    'raises a candlelit cake', 'wishes with closed eyes and clasped hands', 'offers a slice of cake',
    'pops a confetti cone', 'offers a ribbon-wrapped present', 'presents a golden crown',
    'grins beside a sunflower', 'reaches for a hug in a party hat',
  ],
  home: [
    'waves goodbye with a shoulder bag', 'points down with a proud grin', 'lifts a covered serving dish',
    'holds two bowls with a questioning tilt', 'glances nervously at a watch', 'holds up a shopping basket',
    'offers a soft pillow', 'squeezes a heart cushion',
  ],
}

export function portraitContext(context = '') {
  const match = /^\[theme:([a-z]+)\]/.exec(context)
  const theme = match && Object.hasOwn(reactions, match[1]) ? match[1] as ReplyPack : undefined
  return { theme, details: context.slice(match?.[0].length ?? 0).trim().slice(0, 160) }
}

const extraReactions = [
  ['morning', 'peeks over a steaming breakfast mug with a sleepy smile'],
  ['goodnight', 'cuddles a crescent moon with eyes closed'],
  ['welcome-home', 'throws arms wide for a welcome-home hug'],
  ['dinner', 'offers a bowl of rice with a hopeful grin'],
  ['take-care', 'wraps up snugly in a striped scarf'],
  ['proud', 'shows a small gold trophy with a proud smile'],
  ['miss-you', 'clutches a little heart to the chest with watery eyes'],
  ['birthday', 'blows out a candle on a tiny birthday cake'],
  ['gift', 'holds out a ribbon-wrapped gift with a wink'],
  ['cheers', 'raises a glass of sparkling juice in a toast'],
] as const

/**
 * Select emotions for a pack, mixing from available options
 */
function selectEmotions(count: number, customIds?: string[]): EmotionConfig[] {
  if (customIds && customIds.length > 0) {
    return customIds
      .map(id => getEmotionById(id))
      .filter((e): e is EmotionConfig => e !== undefined)
      .slice(0, count)
  }

  const priorityOrder = [
    'ok', 'thanks', 'on-my-way', 'sorry', 'happy',
    'laughing', 'love', 'surprised', 'tired', 'support',
    'excited', 'sad', 'thinking', 'angry',
  ]

  const selected: EmotionConfig[] = []
  for (const id of priorityOrder) {
    if (selected.length >= count) break
    const emotion = getEmotionById(id)
    if (emotion) selected.push(emotion)
  }

  return selected
}

/**
 * Enrich LLM-generated prompt with additional style details
 */
function enrichPrompt(
  prompt: StickerPrompt,
  styleConfig: StyleConfig,
  template: GeneratedStickerPrompt
): GeneratedStickerPrompt {
  const styleAddition = STYLE_PROMPT_ADDITIONS[styleConfig.id] ?? ''

  // Build full prompt with style additions
  const fullPrompt = `${prompt.promptText} ${styleAddition}${STICKER_BASE_REQUIREMENTS}`

  return {
    ...template,
    scene: prompt.scene,
    fullPrompt,
  }
}

const redrawDirection =
  'Illustrate the subject in the photo. Preserve their age, face outline, eye spacing, hair silhouette, skin or fur color, markings and signature accessories. Draw face, body and hands in one medium.'

const previewScenes: Record<FidelityLevel, string> = {
  chibi: 'Hug a huge coral heart. Cheek pressed into it, eyes squeezed into happy crescents.',
  stylized: 'Victory jump! Both arms high, feet kicked back, huge open grin, two confetti marks.',
  high: 'A warm hello. Tilt the head, wave beside the cheek and smile with one raised eyebrow.',
  abstract: 'Laugh so hard the body folds over. One oversized tear flies sideways.',
  minimalist: 'Good night. Sink into a mint pillow, one eyelid barely open, one tiny moon.',
}

function buildFallbackPreviewPrompt(
  styleConfig: StyleConfig,
  photoDescription: string,
  personalContext?: string
): string {
  const details = photoDescription.trim()
  // The picker stores its medium and optional user notes in one field.
  const medium = artDirections.find(item => details.startsWith(item.instruction))
  return [
    redrawDirection,
    'One wordless sticker. For pets use paws.',
    previewScenes[styleConfig.id],
    medium?.instruction ?? STYLE_PROMPT_ADDITIONS[styleConfig.id],
    'Large face, clear gesture, thin white rim, transparent background, clear margins.',
    details.slice(medium?.instruction.length ?? 0).trim(),
    portraitContext(personalContext ?? undefined).details,
  ].filter(Boolean).join(' ')
}

/**
 * Generate fallback pack prompts without LLM
 */
function generateFallbackPackPrompts(
  styleConfig: StyleConfig,
  emotions: EmotionConfig[],
  language: Language,
  characterDescription: string
): GeneratedStickerPrompt[] {
  const textExamples = TEXT_EXAMPLES[language] ?? TEXT_EXAMPLES.en

  return emotions.map((emotion, index) => {
    // US-1.4: ~40% should have text (first 4 of 10 stickers)
    const hasText = index < 4
    const textContent = hasText
      ? emotion.suggestedText[language] ?? textExamples[index % textExamples.length]
      : null

    const promptBase = `LINE sticker of ${characterDescription}, ${emotion.promptHint}`
    const styleAddition = STYLE_PROMPT_ADDITIONS[styleConfig.id] ?? ''
    const textPart = hasText ? `, with text "${textContent}"` : ''

    const fullPrompt = buildStylePrompt(
      styleConfig.id,
      `${promptBase}${textPart}, ${styleAddition}${STICKER_BASE_REQUIREMENTS}`
    )

    return {
      emotion: emotion.id,
      emotionEmoji: emotion.emoji,
      scene: emotion.promptHint,
      fullPrompt,
      hasText,
      textContent,
    }
  })
}

export function buildPackStickerImagePrompt(
  styleName: string,
  scene: string,
  characterContext: string
): string {
  const { details } = portraitContext(characterContext)
  return [
    'Use the approved portrait as a model sheet. Keep the same face outline, eye spacing, hair, markings, accessories, clothing, palette, proportions and brushwork.',
    `New reaction: ${scene}.`,
    'Replace previous props. One clear gesture, natural paws for pets, white rim, transparent background, clear margins. Wordless.',
    details
      ? `Adapt one small prop or gesture to this family or occasion when relevant: ${details}`
      : styleName,
  ].filter(Boolean).join(' ')
}

/**
 * Validate prompt for image generation
 */
export function validatePrompt(prompt: string): { valid: boolean; error?: string } {
  if (!prompt || prompt.trim().length === 0) {
    return { valid: false, error: 'Prompt is empty' }
  }

  if (prompt.length < 10) {
    return { valid: false, error: 'Prompt too short' }
  }

  if (prompt.length > 2000) {
    return { valid: false, error: 'Prompt too long (max 2000 chars)' }
  }

  return { valid: true }
}
