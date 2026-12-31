import { getLocale } from '@/src/lib/server-locale'
import { Library } from './library'

export async function generateMetadata() {
  const { t } = await getLocale()
  return {
    title: t('My LINE images', '我的 LINE 圖片', 'LINE用の画像', 'รูปสำหรับ LINE ของฉัน'),
    robots: { index: false },
    referrer: 'no-referrer',
  }
}

export default function Page() {
  return <Library />
}
