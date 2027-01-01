import { cache } from 'react'
import { Header } from '@/app/components/layout/header'
import { getLocale } from '@/src/lib/server-locale'
import { styleLabel } from '@/src/lib/locale'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { after } from 'next/server'
import { getPackBySlug, incrementViewCount } from '@/src/lib/services/share.service'
import { getShareUrl } from '@/src/lib/utils/share'
import { PublicPackView } from './public-pack-view'

const getPublicPack = cache(getPackBySlug)

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const [{ t }, pack] = await Promise.all([getLocale(), getPublicPack(slug)])

  if (!pack) {
    return { title: t('Pack not found', '找不到貼圖組', 'セットが見つかりません') }
  }

  const style = styleLabel(t, pack.style_name)
  const title = t(`${style} sticker pack`, `${style}貼圖組`, `${style}のスタンプセット`, `ชุดสติกเกอร์${style}`)
  const description = t('Tap a sticker to save it or send it on LINE.', '點選貼圖就能儲存或傳給 LINE 好友。', 'スタンプをタップして保存したり、LINEで送ったりできます。')
  const shareUrl = getShareUrl(slug)

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: shareUrl,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  }
}

export default async function PublicPackPage({ params }: PageProps) {
  const { slug } = await params
  const [{ t }, pack] = await Promise.all([getLocale(), getPublicPack(slug)])

  if (!pack) {
    notFound()
  }

  after(async () => {
    await incrementViewCount(pack.id)
  })

  return (
    <>
      <Header />
      <main id="main-content" className="max-w-5xl mx-auto px-3 pt-6 pb-16 text-center">
        <h1 className="text-4xl md:text-5xl mb-3">{styleLabel(t, pack.style_name)}</h1>
        <p className="text-lg text-muted-foreground mb-6">
          {t('Tap a sticker to save it or send it on LINE.', '點選貼圖就能儲存或傳給 LINE 好友。', 'タップして保存したり、LINEで送ったりできます。')}
        </p>
        <PublicPackView pack={pack} slug={slug} />
        <Link href="/create" className="action mt-6">{t('Make your own stickers', '製作自己的貼圖', '自分のスタンプを作る')}</Link>
      </main>
    </>
  )
}
