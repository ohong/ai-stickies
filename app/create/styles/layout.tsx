import { getLocale } from '@/src/lib/server-locale'


export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('Choose a sticker', '選擇貼圖', 'スタンプを選ぶ'), robots: { index: false } }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
