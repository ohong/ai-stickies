import type { StyleConfig, FidelityLevel } from '../types'

export const STYLES: Record<FidelityLevel, StyleConfig> = {
  high: {
    id: 'high',
    name: 'Painted portrait',
    description: 'A hand-painted likeness with expressive drawn features',
    textStyle: {
      font: 'Rounded Mplus 1c Bold',
      color: '#FFFFFF',
      strokeColor: '#000000',
      strokeWidth: 3,
      position: 'bottom',
      maxLength: 12,
    },
    exampleEmoji: '🎨',
  },
  stylized: {
    id: 'stylized',
    name: 'Stylized',
    description: 'Artistic interpretation with expressive features',
    textStyle: {
      font: 'M PLUS Rounded 1c',
      color: '#FFFFFF',
      strokeColor: '#333333',
      strokeWidth: 2,
      position: 'bottom',
      maxLength: 15,
    },
    exampleEmoji: '✨',
  },
  abstract: {
    id: 'abstract',
    name: 'Abstract',
    description: 'Simplified forms with artistic interpretation',
    textStyle: {
      font: 'Noto Sans',
      color: '#FFFFFF',
      strokeColor: '#222222',
      strokeWidth: 2,
      position: 'center',
      maxLength: 10,
    },
    exampleEmoji: '🔷',
  },
  chibi: {
    id: 'chibi',
    name: 'Chibi',
    description: 'Cute, super-deformed style with big head and small body',
    textStyle: {
      font: 'Kosugi Maru',
      color: '#FFFFFF',
      strokeColor: '#FF69B4',
      strokeWidth: 2,
      position: 'top',
      maxLength: 8,
    },
    exampleEmoji: '🥺',
  },
  minimalist: {
    id: 'minimalist',
    name: 'Minimalist',
    description: 'Clean, simple design with essential features only',
    textStyle: {
      font: 'Inter',
      color: '#333333',
      strokeColor: '#FFFFFF',
      strokeWidth: 1,
      position: 'bottom',
      maxLength: 20,
    },
    exampleEmoji: '⬜',
  },
}

export const STYLE_ORDER: FidelityLevel[] = [
  'chibi',
  'abstract',
  'minimalist',
  'stylized',
  'high',
]

export function getStyleConfig(level: FidelityLevel): StyleConfig {
  return STYLES[level]
}
