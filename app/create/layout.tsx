import { getLocale } from '@/src/lib/server-locale'
import { Header } from '../components/layout/header'
import './studio.css'

export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('Make stickers', '製作貼圖', 'スタンプを作る') }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Header />{children}</>
}
