import { getLocale } from '@/src/lib/server-locale'


export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('My stickers', '我的貼圖', 'マイスタンプ'), robots: { index: false } }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
