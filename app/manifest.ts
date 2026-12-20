import type { MetadataRoute } from 'next'
import { getLocale } from '@/src/lib/server-locale'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { t, locale } = await getLocale()
  return {
    id: '/',
    name: 'AI Stickies',
    short_name: 'AI Stickies',
    lang: locale,
    start_url: '/create/instant',
    display: 'standalone',
    scope: '/',
    theme_color: '#fffaed',
    background_color: '#fffaed',
    icons: [
      { src: '/icons/192.png', type: 'image/png', sizes: '192x192' },
      { src: '/icons/512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcuts: [
      { name: t('My album', '我的相簿', 'マイアルバム'), url: '/collection' },
      { name: t('Photo to sticker', '用照片做貼圖', '写真をスタンプに'), url: '/create/instant' },
      { name: t('AI stickers', 'AI 畫貼圖', 'AIで描く'), url: '/create?new=1' },
    ],
  }
}
