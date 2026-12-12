import { getLocale } from '@/src/lib/server-locale'


export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('Your sticker pack', '你的貼圖組', 'あなたのスタンプセット'), robots: { index: false } }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
