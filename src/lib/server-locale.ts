import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { localeCookie, preferredLocale, translator } from './locale'

export const getLocale = cache(async () => {
  const [jar, request] = await Promise.all([cookies(), headers()])
  const locale = preferredLocale(jar.get(localeCookie)?.value, request.get('accept-language') ?? '')
  return { locale, t: translator(locale) }
})

export function cutoutDescription(t: ReturnType<typeof translator>) {
  return t('Turn a photo into eight LINE replies with your own words and 100 free themes. Your photo stays on this device.',
    '用照片、自訂文字和 100 款免費主題做出 8 張 LINE 回覆貼圖。照片會留在這部裝置上。',
    '写真に好きな言葉を添えて、LINEで使える8つの返事を作ろう。テーマは100種類すべて無料。写真は端末に残ります。',
    'ทำ 8 ข้อความสำหรับ LINE จากรูปเดียว ใส่คำพูดของคุณและเลือกได้ 100 ธีมฟรี รูปจะอยู่ในอุปกรณ์นี้')
}
