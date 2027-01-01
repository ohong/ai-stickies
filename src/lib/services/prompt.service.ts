import { getEmotionById } from '../../constants/emotions'
import { artDirections } from '../../constants/art-directions'
import { STYLE_PROMPT_ADDITIONS } from '../../constants/prompts'
import type { Language, FidelityLevel } from '../../types'
import type { ReplyPack } from '../studio/themes'

export interface PreviewPromptInput {
  style: FidelityLevel
  photoDescription: string
  personalContext?: string
}

export interface StickerPackPromptsInput {
  language: Language
  personalContext?: string
  count: number
}

export interface GeneratedStickerPrompt {
  emotion: string
  scene: string
  hasText: boolean
  textContent: string | null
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

export function generateSimplePreviewPrompt({ style, photoDescription, personalContext }: PreviewPromptInput): string {
  const details = photoDescription.trim()
  // The picker stores its medium and optional user notes in one field.
  const medium = artDirections.find(item => details.startsWith(item.instruction))
  return [
    redrawDirection,
    'One wordless sticker. For pets use paws.',
    previewScenes[style],
    medium?.instruction ?? STYLE_PROMPT_ADDITIONS[style],
    'Large face, clear gesture, thin white rim, transparent background, clear margins.',
    details.slice(medium?.instruction.length ?? 0).trim(),
    portraitContext(personalContext).details,
  ].filter(Boolean).join(' ')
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

const everydayReactions = [
  'ok', 'thanks', 'on-my-way', 'sorry', 'happy',
  'laughing', 'love', 'surprised', 'tired', 'support',
  'excited', 'sad', 'thinking', 'angry',
]

// Persist each reaction once. The worker builds the image prompt from its scene on every attempt.
export function generateSimplePackPrompts({ language, personalContext, count }: StickerPackPromptsInput): GeneratedStickerPrompt[] {
  const { theme } = portraitContext(personalContext)
  const prompts = everydayReactions.slice(0, count).map((emotion, index): GeneratedStickerPrompt => {
    if (theme && index < reactions[theme].length) {
      return { emotion: theme + '-' + (index + 1), scene: reactions[theme][index], hasText: false, textContent: null }
    }
    const reaction = getEmotionById(emotion)
    if (!reaction) throw new Error('Missing reaction: ' + emotion)
    const hasText = index < 4
    return { emotion, scene: reaction.promptHint, hasText, textContent: hasText ? reaction.suggestedText[language] : null }
  })
  for (const [emotion, scene] of extraReactions) {
    if (prompts.length >= count) break
    prompts.push({ emotion, scene, hasText: false, textContent: null })
  }
  return prompts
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
