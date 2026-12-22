'use client'

import Link from 'next/link'
import Image from 'next/image'
import { emailSignInMode } from '@/src/lib/config'
import { useSession } from '@/src/hooks/use-session'
import { Header } from '../components/layout/header'
import { useLocale } from '../components/locale-provider'
import { Icon, Mascot } from '../components/brand'

export default function HistoryPage() {
  const { t, locale } = useLocale()
  const { history, signedIn, isLoading, error, refresh } = useSession(true)
  const date = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  const statuses = {
    completed: t('Completed', '已完成', '完成'),
    processing: t('In progress', '製作中', '作成中'),
    failed: t('Needs attention', '需要處理', 'ご確認ください'),
    pending: t('Queued', '等待中', '順番待ち'),
  }
  return (
    <>
      <Header />
      <main id="main-content" className="mx-auto max-w-3xl px-5 pt-8 pb-20 text-center">
        <h1 className="text-4xl sm:text-5xl">{t('My stickers', '我的貼圖', 'マイスタンプ')}</h1>
        <div className="mt-2 flex flex-wrap justify-center gap-x-6">
          <Link className="text-link" href="/collection">
            <Icon name="album" size={18}/>{t('Open my album on this device','打開這部裝置上的相簿','この端末のアルバムを開く')}
          </Link>
          {(signedIn || emailSignInMode() !== 'off') && (
            <Link className="text-link" href="/characters">
              <Icon name="photo" size={18}/>{t('My characters', '我的角色', 'マイキャラクター', 'ตัวละครของฉัน')}
            </Link>
          )}
        </div>
        <p className="mt-3 mb-7 text-lg text-muted-foreground">{t('Open a set to share or save your favorites.', '點選一組貼圖，就可以分享或儲存。', 'セットを開いて、お気に入りを共有・保存できます。')}</p>
        {isLoading ? <p role="status">{t('Loading…', '載入中…', '読み込み中…')}</p>
          : error ? (
            <div role="alert" className="py-10">
              <p>{t('Couldn’t open your stickers.', '無法載入你的貼圖。', 'スタンプを読み込めませんでした。')}</p>
              <button className="text-link" onClick={refresh}>{t('Try again', '再試一次', 'もう一度試す')}</button>
            </div>
          ) : (
            <>
              {!history.length ? (
                <div className="py-8">
                  <Mascot pose="draw" size={148} />
                  <p className="mt-6 text-xl font-bold">{t('No stickers yet', '還沒有貼圖', 'まだスタンプがありません')}</p>
                </div>
              ) : <div className="grid gap-3 mb-7">
                {history.map(item => (
                  <Link key={item.generationId} href={`/create/${item.stage === 'previews' ? 'styles' : 'results'}?generationId=${item.generationId}`}
                    className="flex gap-3 sm:gap-5 items-center rounded-2xl border bg-white p-3 text-left hover:border-foreground">
                    {item.cover
                      ? <Image src={item.cover} width={82} height={82} alt="" unoptimized className="size-17 sm:size-20 object-contain" />
                      : <Icon name="album" size={54} className="mx-2" />}
                    <div className="flex-1">
                      <h2 className="text-lg font-extrabold">{item.stage === 'checkout'
                        ? t('Stickers & checkout', '貼圖與結帳', 'スタンプとお支払い')
                        : item.stage === 'previews'
                          ? t('Style previews', '貼圖預覽', 'プレビュー')
                          : t('Sticker pack', '貼圖組', 'スタンプセット')}</h2>
                      <p className={item.status === 'failed' ? 'text-destructive' : 'text-foreground'}>
                        {item.stage === 'checkout' ? t('Check order status', '查看訂單狀態', '注文状況を確認') : statuses[item.status]}
                        {!!item.styleCount && <span> · {t(`${item.styleCount} style${item.styleCount > 1 ? 's' : ''}`, `${item.styleCount} 種畫風`, `${item.styleCount}種類`, `${item.styleCount} สไตล์`)}</span>}
                      </p>
                      <time className="text-sm text-muted-foreground" dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time>
                    </div>
                    <Icon name="right" />
                  </Link>
                ))}
              </div>}
              <Link className="action" href="/create?new=1"><Icon name="plus" />{t('Create stickers', '製作新貼圖', 'スタンプを作る')}</Link>
              <p className="mt-8 max-w-lg mx-auto text-muted-foreground text-balance">
                {signedIn ? t('Your stickers are saved to your account.', '貼圖已儲存在你的帳號中。', 'スタンプはアカウントに保存されます。')
                  : t('Without an account, your stickers may be removed after 24 hours of inactivity.', '若未登入，連續 24 小時未使用後，貼圖可能會被清除。', 'ログインしていない場合、24時間利用がないとスタンプが削除されることがあります。')}
              </p>
              {!signedIn && emailSignInMode() !== 'off' && <Link className="text-link" href="/login?next=/history">{t('Sign in to keep them', '登入保留貼圖', 'ログインして保存する')}</Link>}
            </>
          )}
      </main>
    </>
  )
}
