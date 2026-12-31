import { Header } from '@/app/components/layout/header'
import { getLocale } from '@/src/lib/server-locale'
import { Guide } from './guide'

export async function generateMetadata() {
  const { t } = await getLocale()
  return {
    title: t('Publish LINE stickers', '上架 LINE 貼圖', 'LINEスタンプの販売', 'เผยแพร่สติกเกอร์ LINE'),
  }
}

export default async function Page({ searchParams }: { searchParams: Promise<{ path?: string }> }) {
  const { path } = await searchParams
  return (
    <>
      <Header />
      <Guide key={path} path={path === 'market' || path === 'animated' ? path : 'maker'} />
    </>
  )
}
