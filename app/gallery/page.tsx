import Image from 'next/image'
import Link from 'next/link'
import { getPublicPacks } from '@/src/lib/services/gallery.service'
import { Header } from '@/app/components/layout/header'
import { Mascot } from '@/app/components/brand'
import { styleLabel } from '@/src/lib/locale'
import { getLocale } from '@/src/lib/server-locale'

export async function generateMetadata() {
  const { t } = await getLocale()
  const title = t('Sticker gallery', '公開作品集', 'スタンプギャラリー')
  const description = t('View public packs by AI Stickies creators.', '看看大家用 AI Stickies 製作的公開貼圖。', 'みんながAI Stickiesで作ったスタンプを見てみよう。')
  return { title, description, openGraph: { title, description } }
}

const PACKS_PER_PAGE = 12

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { t } = await getLocale()
  const input = Number((await searchParams).page)
  const page = Number.isSafeInteger(input) && input > 0 && input < 1_000_000 ? input : 1
  const { packs, total } = await getPublicPacks({ page, limit: PACKS_PER_PAGE })
  const totalPages = Math.ceil(total / PACKS_PER_PAGE)

  return (
    <>
      <Header />
      <main id="main-content" className="max-w-6xl mx-auto px-4 pt-6 pb-16 text-center">
        <h1 className="text-4xl sm:text-5xl mb-4">{t('Sticker gallery', '公開作品集', 'スタンプギャラリー')}</h1>
        {packs.length === 0 ? (
          <div className="mt-10">
            <Mascot pose="heart" size={160} />
            <p className="text-lg text-muted-foreground my-6">
              {total > 0
                ? t('There are no packs on this page.', '這一頁沒有貼圖組。', 'このページにセットはありません。')
                : t('No public packs yet. Try these five sample stickers.', '還沒有公開作品。先來試試五張範例貼圖吧！', '公開中のセットはまだありません。5枚のサンプルを試してみてください。')}
            </p>
            <Link href={total > 0 ? '/gallery' : '/create/styles?example=garden'} className="action">
              {total > 0 ? t('Back to gallery', '返回作品集', 'ギャラリーに戻る') : t('Try the sample', '試用範例', 'サンプルを試す')}
            </Link>
          </div>
        ) : (
          <>
            <p className="text-lg text-muted-foreground mb-8">
              {t('Open a pack to share a sticker.', '打開一組貼圖，挑一張傳給朋友。', 'セットを開いて、お気に入りの1枚を送ろう。')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {packs.map((pack, index) => (
                <Link key={pack.id} href={`/packs/${pack.shareSlug}`} className="p-3 rounded-3xl border bg-card hover:border-primary">
                  <span className="sr-only">{t(`Pack ${(page - 1) * PACKS_PER_PAGE + index + 1}`, `第 ${(page - 1) * PACKS_PER_PAGE + index + 1} 組`, `${(page - 1) * PACKS_PER_PAGE + index + 1}セット目`, `ชุดที่ ${(page - 1) * PACKS_PER_PAGE + index + 1}`)}</span>
                  <div className="grid grid-cols-2 gap-1">
                    {pack.thumbnails.map((url, i) => (
                      <Image key={i} src={url} alt="" width={185} height={160} unoptimized
                        className="w-full aspect-square rounded-2xl bg-[#fff7e7] object-contain p-2" />
                    ))}
                  </div>
                  <h2 className="text-xl mt-3">{styleLabel(t, pack.styleName)}</h2>
                </Link>
              ))}
            </div>
            {totalPages > 1 && (
              <nav className="flex items-center justify-center gap-4 mt-8">
                {page > 1 && <Link href={`/gallery?page=${page - 1}`} className="text-link">{t('Previous', '上一頁', '前へ')}</Link>}
                <span>{page} / {totalPages}</span>
                {page < totalPages && <Link href={`/gallery?page=${page + 1}`} className="text-link">{t('Next', '下一頁', '次へ')}</Link>}
              </nav>
            )}
          </>
        )}
      </main>
    </>
  )
}
