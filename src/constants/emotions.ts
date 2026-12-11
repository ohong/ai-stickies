import type { EmotionConfig, Language } from '../types'

export const EMOTIONS: EmotionConfig[] = [
  {
    id: 'happy',
    labelKey: 'emotion.happy',
    emoji: '😊',
    promptHint: 'launches one open palm upward like a victory flag, wide laughing grin, one clean burst behind the lifted hand',
    suggestedText: {
      en: 'Yay!',
      ja: 'やったー！',
      'zh-TW': '耶！',
      'zh-CN': '耶！',
      th: 'เย้!',
      id: 'Hore!',
      ko: '야호!',
    },
  },
  {
    id: 'sad',
    labelKey: 'emotion.sad',
    emoji: '😢',
    promptHint: 'sinks inside the collar with a wobbly lower lip and one oversized teardrop, shoulders low and hands tucked in',
    suggestedText: {
      en: 'So sad...',
      ja: '悲しい...',
      'zh-TW': '好難過...',
      'zh-CN': '好难过...',
      th: 'เศร้า...',
      id: 'Sedih...',
      ko: '슬퍼...',
    },
  },
  {
    id: 'excited',
    labelKey: 'emotion.excited',
    emoji: '🤩',
    promptHint: 'lifts both fists in a sharp V, grinning with eyes squeezed shut, one curved streak traces the bounce',
    suggestedText: {
      en: 'Wow!',
      ja: 'わーい！',
      'zh-TW': '哇！',
      'zh-CN': '哇！',
      th: 'ว้าว!',
      id: 'Wah!',
      ko: '와!',
    },
  },
  {
    id: 'tired',
    labelKey: 'emotion.tired',
    emoji: '😴',
    promptHint: 'melts sideways onto a single soft pillow, one half-open eye and a limp hand hanging over the edge',
    suggestedText: {
      en: 'So tired...',
      ja: '疲れた...',
      'zh-TW': '好累...',
      'zh-CN': '好累...',
      th: 'เหนื่อย...',
      id: 'Capek...',
      ko: '피곤해...',
    },
  },
  {
    id: 'love',
    labelKey: 'emotion.love',
    emoji: '😍',
    promptHint: 'leans into a hug around one oversized heart with both arms, softened eyes and cheeks pressed against it',
    suggestedText: {
      en: 'Love it!',
      ja: '大好き！',
      'zh-TW': '超愛！',
      'zh-CN': '超爱！',
      th: 'รักเลย!',
      id: 'Suka!',
      ko: '좋아해!',
    },
  },
  {
    id: 'thanks',
    labelKey: 'emotion.thanks',
    emoji: '🙏',
    promptHint: 'offers a single tiny wrapped gift in both outstretched hands, looking up with a bashful closed-eye smile',
    suggestedText: {
      en: 'Thanks!',
      ja: 'ありがとう！',
      'zh-TW': '謝謝！',
      'zh-CN': '谢谢！',
      th: 'ขอบคุณ!',
      id: 'Terima kasih!',
      ko: '고마워!',
    },
  },
  {
    id: 'sorry',
    labelKey: 'emotion.sorry',
    emoji: '🙇',
    promptHint: 'bows with shoulders drawn in and a sheepish sideways glance under the fringe, one curved sweat drop',
    suggestedText: {
      en: 'Sorry!',
      ja: 'ごめん！',
      'zh-TW': '抱歉！',
      'zh-CN': '对不起！',
      th: 'ขอโทษ!',
      id: 'Maaf!',
      ko: '미안해!',
    },
  },
  {
    id: 'ok',
    labelKey: 'emotion.ok',
    emoji: '👌',
    promptHint: 'punches one distinct thumbs-up toward the viewer, one confident squint and a short action arc',
    suggestedText: {
      en: 'Got it!',
      ja: '了解！',
      'zh-TW': '收到！',
      'zh-CN': '收到！',
      th: 'โอเค!',
      id: 'OK!',
      ko: '알겠어!',
    },
  },
  {
    id: 'on-my-way',
    labelKey: 'emotion.onMyWay',
    emoji: '',
    promptHint: 'dashes sideways with one arm pumping and a bag tucked under the other arm, leaning hard into one sweeping speed trail',
    suggestedText: {
      en: 'On my way!',
      ja: '今向かってる！',
      'zh-TW': '在路上了！',
      'zh-CN': '在路上了！',
      th: 'กำลังไป!',
      id: 'Lagi di jalan!',
      ko: '가는 중!',
    },
  },
  {
    id: 'support',
    labelKey: 'emotion.support',
    emoji: '',
    promptHint: 'leans forward with a determined warm smile, raises one fist near the chin and presents an open supportive palm toward the viewer',
    suggestedText: {
      en: 'You got this!',
      ja: '応援してる！',
      'zh-TW': '加油！',
      'zh-CN': '加油！',
      th: 'สู้ ๆ!',
      id: 'Semangat!',
      ko: '파이팅!',
    },
  },
  {
    id: 'thinking',
    labelKey: 'emotion.thinking',
    emoji: '🤔',
    promptHint: 'tilts head far sideways with a raised brow and a thumb under the chin, glancing toward one empty thought bubble',
    suggestedText: {
      en: 'Hmm...',
      ja: 'うーん...',
      'zh-TW': '嗯...',
      'zh-CN': '嗯...',
      th: 'อืม...',
      id: 'Hmm...',
      ko: '음...',
    },
  },
  {
    id: 'surprised',
    labelKey: 'emotion.surprised',
    emoji: '😲',
    promptHint: 'recoils in a three-quarter pose with round eyes, a tiny O-shaped mouth and fingers splayed at the collar',
    suggestedText: {
      en: 'What?!',
      ja: 'えっ！？',
      'zh-TW': '什麼！？',
      'zh-CN': '什么！？',
      th: 'อะไร!?',
      id: 'Apa!?',
      ko: '뭐!?',
    },
  },
  {
    id: 'angry',
    labelKey: 'emotion.angry',
    emoji: '😤',
    promptHint: 'folds arms tight and turns away with puffed cheeks, a sidelong glare and one puff of steam',
    suggestedText: {
      en: 'Grr!',
      ja: 'むかっ！',
      'zh-TW': '氣！',
      'zh-CN': '气！',
      th: 'โกรธ!',
      id: 'Kesal!',
      ko: '화나!',
    },
  },
  {
    id: 'laughing',
    labelKey: 'emotion.laughing',
    emoji: '🤣',
    promptHint: 'doubles over laughing with eyes shut and one hand on the belly, a single tear flicking sideways',
    suggestedText: {
      en: 'LOL',
      ja: 'www',
      'zh-TW': '笑死',
      'zh-CN': '笑死',
      th: '555',
      id: 'Wkwk',
      ko: 'ㅋㅋㅋ',
    },
  },
]

export const EMOTION_IDS = EMOTIONS.map(e => e.id)

export function getEmotionById(id: string): EmotionConfig | undefined {
  return EMOTIONS.find(e => e.id === id)
}

export function getEmotionText(emotionId: string, language: Language): string {
  const emotion = getEmotionById(emotionId)
  return emotion?.suggestedText[language] ?? ''
}

export function buildEmotionPrompt(emotionId: string): string {
  const emotion = getEmotionById(emotionId)
  return emotion?.promptHint ?? ''
}
