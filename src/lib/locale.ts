import type { FidelityLevel } from '@/src/types'
import { replySet, themedReaction } from './studio/themes'
import { thai } from './thai'

export const siteLanguages = { en: 'English', 'zh-TW': '繁體中文', ja: '日本語', th: 'ไทย' } as const
export type Locale = keyof typeof siteLanguages
export const localeCookie = 'stickies-language'

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && Object.hasOwn(siteLanguages, value)
}

export function preferredLocale(saved?: string, accepted = ''): Locale {
  if (isLocale(saved)) return saved

  const candidates = accepted.toLowerCase().split(',').map(entry => {
    const [tag, weight] = entry.trim().split(/\s*;\s*q=/)
    return { tag: tag.split('-')[0], weight: weight === undefined ? 1 : Number(weight) }
  }).filter(({ weight }) => weight > 0 && weight <= 1)
    .sort((a, b) => b.weight - a.weight)

  for (const { tag } of candidates) {
    if (tag === 'zh') return 'zh-TW'
    if (tag === 'en' || tag === 'ja' || tag === 'th') return tag
  }
  return 'en'
}

export function translator(locale: Locale) {
  return (en: string, zhTW: string, ja: string, th?: string) => {
    if (locale === 'th') return th ?? thai(en)
    if (locale === 'zh-TW') return zhTW
    if (locale === 'ja') return ja
    return en
  }
}

export type Translate = ReturnType<typeof translator>

export function styleLabel(t: Translate, style: FidelityLevel | string) {
  switch (style.toLowerCase()) {
    case 'high fidelity':
    case 'painted portrait':
    case 'high': return t('Painted portrait', '手繪肖像', '手描き似顔絵')
    case 'stylized': return t('Stylized', '插畫風', 'イラスト')
    case 'abstract': return t('Abstract', '抽象風', 'ポップ')
    case 'minimalist': return t('Minimalist', '簡約風', 'シンプル')
    case 'chibi': return t('Chibi', '可愛Ｑ版', 'ちびキャラ')
    default: return style
  }
}

export function reactionLabel(t: Translate, emotion?: string | null) {
  const slot = themedReaction(emotion)
  if (slot) return replySet(t, slot.pack)[slot.index][1]
  const labels: Record<string, string> = {
    happy: t('Happy', '開心', 'うれしい'),
    sad: t('Sad', '難過', '悲しい'),
    excited: t('Excited', '興奮', 'わくわく'),
    tired: t('Tired', '好累', 'お疲れさま'),
    love: t('Love', '愛你', '大好き'),
    thanks: t('Thanks', '謝謝', 'ありがとう'),
    sorry: t('Sorry', '對不起', 'ごめんね'),
    ok: t('OK', '好的', '了解'),
    'on-my-way': t('On my way', '在路上了', '今向かってるよ'),
    support: t('Cheering you on', '加油', '応援してるよ'),
    thinking: t('Thinking', '讓我想想', '考え中'),
    surprised: t('Surprised', '驚訝', 'びっくり'),
    angry: t('Angry', '生氣', 'ぷんぷん'),
    laughing: t('Laughing', '大笑', '大笑い'),
    morning: t('Good morning', '早安', 'おはよう', 'อรุณสวัสดิ์'),
    goodnight: t('Good night', '晚安', 'おやすみ', 'ฝันดี'),
    'welcome-home': t('Welcome home', '歡迎回家', 'おかえり', 'กลับมาแล้วเหรอ'),
    dinner: t('Dinner time', '吃飯囉', 'ごはんだよ', 'กินข้าวกัน'),
    'take-care': t('Take care', '照顧好自己', '元気でね', 'ดูแลตัวเองนะ'),
    proud: t('So proud!', '好驕傲！', '自慢だよ！', 'ภูมิใจจัง'),
    'miss-you': t('Miss you', '想你了', '会いたいな', 'คิดถึงนะ'),
    birthday: t('Happy birthday', '生日快樂', '誕生日おめでとう', 'สุขสันต์วันเกิด'),
    gift: t('A gift for you', '送給你', 'プレゼントだよ', 'ของขวัญให้เธอ'),
    cheers: t('Cheers!', '乾杯！', '乾杯！', 'ชนแก้ว!'),
  }
  return (emotion && Object.hasOwn(labels, emotion.toLowerCase()) && labels[emotion.toLowerCase()]) || t('Sticker', '貼圖', 'スタンプ')
}
