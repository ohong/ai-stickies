'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { Icon, Mascot } from '@/app/components/brand'
import { PackReplies, type PackDetails } from '@/src/components/studio/pack-replies'
import { emailSignInMode } from '@/src/lib/config'
import { isLocale, siteLanguages, styleLabel, type Locale } from '@/src/lib/locale'
import type { Character } from '@/src/lib/services/character.service'

type Library = { characters: Character[]; hasMore: boolean }

function SignIn({ next }: { next: string }) {
  const { t } = useLocale()
  return emailSignInMode() === 'off'
    ? <p role="alert">{t('Sign-in is temporarily unavailable', '暫時無法登入', '現在ログインできません')}</p>
    : <Link className="action" href={'/login?next=' + encodeURIComponent(next)}>
        {t('Sign in to see your characters', '登入查看你的角色', 'ログインしてキャラクターを見る', 'เข้าสู่ระบบเพื่อดูตัวละครของคุณ')}
      </Link>
}

function ReuseCharacter({ character }: { character: Character }) {
  const router = useRouter()
  const { t, locale } = useLocale()
  const [language, setLanguage] = useState<Locale>(locale)
  const [details, setDetails] = useState<PackDetails>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<number>()
  const attempt = useRef<{ payload: string; id: string } | null>(null)

  async function reuse() {
    if (busy || !details) return
    setBusy(true)
    setError(undefined)
    try {
      const payload = JSON.stringify({ sourcePreviewId: character.id, language, ...details })
      if (attempt.current?.payload !== payload) attempt.current = { payload, id: crypto.randomUUID() }
      const generationId = attempt.current.id
      const response = await fetch('/api/generate/previews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generationId, sourcePreviewId: character.id, language, ...details }),
      })
      if (response.ok && (await response.json()).generationId === generationId) {
        router.push('/create/styles?generationId=' + generationId)
        return
      }
      setError(response.status)
    } catch {
      setError(500)
    }
    setBusy(false)
  }

  return (
    <>
      <Link href="/characters" className="text-link mb-3">
        {t('My characters', '我的角色', 'マイキャラクター', 'ตัวละครของฉัน')}
      </Link>
      <h1>{t('Make another set', '再做一組貼圖', '新しいセットを作る', 'ทำสติกเกอร์อีกชุด')}</h1>
      <Image className="mx-auto my-3 size-36 object-contain" src={character.previewUrl}
        unoptimized width={180} height={180} alt={styleLabel(t, character.style)} />
      <p className="lead">
        {t('Reuse this portrait for free. Review pack prices before paying.', '免費沿用這個角色。付款前可以先查看貼圖組價格。', 'この似顔絵の再利用は無料です。購入前にセットの料金を確認できます。', 'ใช้ภาพนี้ซ้ำได้ฟรี ดูราคาชุดสติกเกอร์ก่อนชำระเงินได้')}
      </p>
      <fieldset disabled={busy} className="min-w-0">
        <label className="art-direction">
          <span>{t('Reply language', '貼圖語言', 'スタンプの言語')}</span>
          <select value={language} onChange={event => {
            if (isLocale(event.target.value) && event.target.value !== language) {
              setDetails(undefined)
              setLanguage(event.target.value)
            }
          }}>
            {Object.entries(siteLanguages).map(([id, label]) => <option key={id} value={id} lang={id}>{label}</option>)}
          </select>
        </label>
        <PackReplies language={language} onChange={setDetails} />
        {error === 401 ? <SignIn next={'/characters?selected=' + character.id} /> : (
          <button type="button" className="action mt-5" disabled={!details || busy} onClick={reuse}>
            {busy ? t('Preparing…', '準備中…', '準備中…')
              : t('Use this character', '使用這個角色', 'このキャラクターを使う', 'ใช้ตัวละครนี้')}
          </button>
        )}
      </fieldset>
      {error && error !== 401 && <p role="alert" className="notice">{error === 403
        ? t('You’ve reached the daily reuse limit. Try again later.', '已達每日重複使用上限，請稍後再試。', '本日の再利用上限に達しました。後でもう一度お試しください。', 'ใช้รูปซ้ำครบโควตาประจำวันแล้ว โปรดลองอีกครั้งภายหลัง')
        : error === 404 ? t('This character is unavailable.', '無法使用此角色。', 'このキャラクターは利用できません。', 'ตัวละครนี้ไม่พร้อมใช้งาน')
          : t('Couldn’t start this set. Please try again.', '無法開始製作，請再試一次。', 'セットを作成できませんでした。もう一度お試しください。', 'เริ่มทำชุดนี้ไม่ได้ โปรดลองอีกครั้ง')}</p>}
    </>
  )
}

export function CharacterLibrary({ query }: { query: string }) {
  const { t, locale } = useLocale()
  const [library, setLibrary] = useState<Library>()
  const [error, setError] = useState<number>()
  const [attempt, retry] = useState(0)
  const params = new URLSearchParams(query)
  const page = Number(params.get('page') ?? 1)
  const suffix = query ? '?' + query : ''
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const res = await fetch('/api/characters' + suffix, { signal: controller.signal, cache: 'no-store' })
        if (!res.ok) setError(res.status)
        else setLibrary(await res.json())
      } catch {
        if (!controller.signal.aborted) setError(500)
      }
    }
    void load()
    return () => controller.abort()
  }, [suffix, attempt])

  if (params.has('selected') && library?.characters[0]) return <ReuseCharacter character={library.characters[0]} />
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  return (
    <>
      <h1>{t('My characters', '我的角色', 'マイキャラクター', 'ตัวละครของฉัน')}</h1>
      <p className="lead">{t('Choose a portrait from your previews or purchases to make another set.', '選擇預覽或已購買貼圖中的角色，製作新的一組。', 'プレビューや購入済みの似顔絵を選んで、新しいセットを作れます。', 'เลือกภาพจากตัวอย่างหรือชุดที่ซื้อไว้เพื่อทำสติกเกอร์ชุดใหม่')}</p>
      {error === 401 ? <SignIn next={'/characters' + suffix} />
        : error === 404 || error === 400 ? (
          <div role="alert">
            <p>{t('This character is unavailable.', '無法使用此角色。', 'このキャラクターは利用できません。', 'ตัวละครนี้ไม่พร้อมใช้งาน')}</p>
            <Link className="text-link" href="/characters">{t('My characters', '我的角色', 'マイキャラクター', 'ตัวละครของฉัน')}</Link>
          </div>
        ) : error ? (
          <div role="alert">
            <p>{t('Couldn’t open your stickers.', '無法載入你的貼圖。', 'スタンプを読み込めませんでした。')}</p>
            <button className="text-link" onClick={() => { setError(undefined); retry(v => v + 1) }}>{t('Try again', '再試一次', 'もう一度試す')}</button>
          </div>
        ) : !library ? <p role="status">{t('Loading…', '載入中…', '読み込み中…')}</p> : (
          <>
            {library.characters.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {library.characters.map(character => (
                  <Link key={character.id} href={'/characters?selected=' + character.id}
                    className="rounded-2xl border bg-white p-3 hover:border-foreground">
                    <Image src={character.previewUrl} width={180} height={180} alt="" unoptimized className="aspect-square w-full object-contain" />
                    <h2 className="mt-2 font-extrabold">{styleLabel(t, character.style)}</h2>
                    <time className="text-sm text-muted-foreground" dateTime={character.createdAt}>{date.format(new Date(character.createdAt))}</time>
                  </Link>
                ))}
              </div>
            ) : <div className="mb-5">
              <Mascot pose="draw" size={148} />
              <p>{t('No characters here yet.', '這裡還沒有角色。', 'まだキャラクターはありません。', 'ยังไม่มีตัวละครที่นี่')}</p>
            </div>}
            <div className="my-4 flex justify-center gap-5">
              {page > 1 && <Link className="text-link" href={'/characters?page=' + (page - 1)}>{t('Previous', '上一頁', '前へ')}</Link>}
              {library.hasMore && <Link className="text-link" href={'/characters?page=' + (page + 1)}>{t('Next', '下一頁', '次へ')}</Link>}
            </div>
            <Link className="action" href="/create?new=1"><Icon name="plus" />{t('New character', '新增角色', '新しいキャラクター', 'สร้างตัวละครใหม่')}</Link>
          </>
        )}
      <div className="mt-4"><Link className="text-link" href="/history">{t('My stickers', '我的貼圖', 'マイスタンプ')}</Link></div>
    </>
  )
}
