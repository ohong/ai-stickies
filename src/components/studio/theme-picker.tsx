'use client'

import { useEffect, useRef, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { paint, type Design, type Subject } from '@/src/lib/studio/paint'
import type { Translate } from '@/src/lib/locale'
import { families, themes, themeById, type Family } from '@/src/lib/studio/themes'

export function Swatch({ subject, design }: { subject: Subject; design: Design }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const recipe = JSON.stringify(design)
  useEffect(() => {
    const node = canvas.current
    if (!node) return
    let active = true
    const observer = new IntersectionObserver(
      entries => {
        if (!entries.some(entry => entry.isIntersecting)) return
        observer.disconnect()
        void document.fonts.ready.then(() => {
          if (!active) return
          const preview = paint(subject, JSON.parse(recipe), 0.65)
          node.width = preview.width
          node.height = preview.height
          node.getContext('2d')?.drawImage(preview, 0, 0)
          preview.width = 0
        })
      },
      { root: node.closest('.theme-grid'), rootMargin: '250px' }
    )
    observer.observe(node)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [subject, recipe])
  return <canvas aria-hidden="true" ref={canvas} className="sticker-swatch" width={276} height={244} />
}

interface PickerProps {
  subject: Subject
  design: Design
  change: (design: Design) => void
}

function inTheme(t: Translate, design: Design, theme: string): Design {
  const next = { ...design, theme, variation: 0, palette: undefined }
  if (design.caption && !design.suggested) return next
  const words = themeById(theme)?.prompt
  return { ...next, caption: words ? t(...words) : '', suggested: !!words }
}

export function ThemePicker({ subject, design, change }: PickerProps) {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  const quick = ['', 'love-letter', 'electric', 'cherry-soda', 'sweet-dreams']
  if (!quick.includes(design.theme)) quick[4] = design.theme
  return (
    <div className="theme-strip" role="group" aria-label={t('Themes', '主題', 'テーマ')}>
      {quick.map(id => {
        const theme = themeById(id)
        const selected = design.theme === id
        const name = theme ? t(...theme.title) : t('No frame', '不加外框', 'フレームなし')
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            title={name}
            aria-label={name}
            onClick={() =>
              change(
                selected && theme ? { ...design, variation: (design.variation ?? 0) + 1 } : inTheme(t, design, id)
              )
            }
          >
            <Swatch subject={subject} design={selected ? design : inTheme(t, design, id)} />
          </button>
        )
      })}
      <button type="button" className="show-themes" onClick={() => setOpen(true)}>
        <Icon name="grid" size={18} />
        {t('All 100', '全 100 款', '全100種')}
      </button>
      {open && <ThemeBrowser subject={subject} design={design} change={change} close={() => setOpen(false)} />}
    </div>
  )
}

const favoritesKey = 'stickies-favorite-themes'
function favoriteThemes(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(favoritesKey) ?? '[]')
    return Array.isArray(ids) ? ids.filter(id => themeById(id)) : []
  } catch {
    return []
  }
}

function recommendations(subject: Subject) {
  const hour = new Date().getHours()
  const season = Math.floor(((new Date().getMonth() + 1) % 12) / 3)
  return [
    hour < 6 || hour >= 19 ? 'sweet-dreams' : hour < 11 ? 'good-morning' : hour < 15 ? 'picnic' : 'cherry-soda',
    ['first-snow', 'spring-bloom', 'summer-splash', 'autumn-walk'][season],
    subject.original.width > subject.original.height ? 'soda-shop' : 'love-letter',
    'big-feelings',
    'sunday-special',
    'bear-hug',
    'in-a-hurry',
    'express',
    'paw-prints',
    'thank-you',
    'little-duck',
  ]
}

function ThemeBrowser({ subject, design, change, close }: PickerProps & { close: () => void }) {
  const { t } = useLocale()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<string>('')
  const [favorites, setFavorites] = useState(favoriteThemes)
  const [warning, setWarning] = useState(false)
  const [size, setSize] = useState('M')
  const [suggested] = useState(() => recommendations(subject))
  const list = useRef<HTMLDivElement>(null)
  const search = query.trim().toLocaleLowerCase()
  const options = themes.filter(theme => {
    if (group === 'favorites' && !favorites.includes(theme.id)) return false
    if (group && group !== 'favorites' && group !== theme.family) return false
    return (
      !search ||
      [
        ...theme.title,
        ...(theme.prompt ?? []),
        ...families[theme.family],
        theme.charm,
        theme.pattern,
        theme.shape,
      ].some(label => label.toLocaleLowerCase().includes(search))
    )
  })
  if (!group && !search) {
    const rank = new Map(suggested.map((id, index) => [id, index]))
    options.sort((a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size))
  }
  function favorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id]
    setFavorites(next)
    try {
      localStorage.setItem(favoritesKey, JSON.stringify(next))
    } catch {
      setWarning(true)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={v => {
        if (!v) close()
      }}
    >
      <DialogContent
        className="theme-browser sm:max-w-3xl"
        onOpenAutoFocus={e => {
          e.preventDefault()
          list.current?.focus()
        }}
      >
        <DialogTitle className="heading">{t('Pick a theme', '選一個主題', 'テーマを選ぼう')}</DialogTitle>
        <DialogDescription className="sr-only">
          {t(
            'See your sticker in every theme. Save favorites with the heart.',
            '預覽每款主題，點愛心就能收藏。',
            '自分の写真でプレビュー。ハートでお気に入りに登録できます。'
          )}
        </DialogDescription>
        <div className="theme-find">
          <label>
            <Icon name="search" size={18} />
            <input
              type="search"
              value={query}
              aria-label={t('Search themes', '搜尋主題', 'テーマを検索')}
              placeholder={t('Search 100 themes', '搜尋 100 款主題', '100種類から検索')}
              onChange={e => {
                setQuery(e.target.value)
                list.current?.scrollTo(0, 0)
              }}
            />
          </label>
          <div className="choice-pills" role="group" aria-label={t('Preview size', '預覽大小', '表示サイズ')}>
            {['S', 'M', 'L'].map(value => (
              <button key={value} aria-pressed={value === size} type="button" onClick={() => setSize(value)}>
                {value}
              </button>
            ))}
          </div>
        </div>
        <div className="theme-filters choice-pills" aria-label={t('Categories', '分類', 'カテゴリー')} role="group">
          {['', 'favorites', ...Object.keys(families)].map(id => (
            <button
              key={id}
              type="button"
              aria-pressed={id === group}
              onClick={e => {
                setGroup(id)
                list.current?.scrollTo(0, 0)
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              }}
            >
              {id === 'favorites' ? (
                <>
                  <Icon name="heart" size={17} />
                  {t('Favorites', '我的最愛', 'お気に入り')}
                </>
              ) : id ? (
                t(...families[id as Family])
              ) : (
                t('All', '全部', 'すべて')
              )}
            </button>
          ))}
        </div>
        {warning && (
          <p role="alert">
            {t(
              'Your browser can’t keep favorites after you close this window.',
              '關閉視窗後，瀏覽器將無法保留我的最愛。',
              'このブラウザでは画面を閉じるとお気に入りが消えます。'
            )}
          </p>
        )}
        <div ref={list} tabIndex={-1} className="theme-grid" data-size={size}>
          {!options.length && (
            <p className="col-span-full py-10 text-center">
              {group === 'favorites' && !favorites.length
                ? t(
                    'Tap the heart on any theme to keep it here.',
                    '點主題上的愛心，就能收藏到這裡。',
                    'テーマのハートを押すと、ここに表示されます。'
                  )
                : t(
                    'No matching themes. Try another word or category.',
                    '找不到符合的主題，換個關鍵字或分類試試。',
                    'キーワードやカテゴリーを変えてみてください。'
                  )}
            </p>
          )}
          {options.map(theme => {
            const active = favorites.includes(theme.id)
            const name = t(...theme.title)
            return (
              <div className="theme-card" key={theme.id}>
                <button
                  type="button"
                  aria-pressed={theme.id === design.theme}
                  onClick={() => {
                    change(inTheme(t, design, theme.id))
                    close()
                  }}
                >
                  <Swatch
                    subject={subject}
                    design={theme.id === design.theme ? design : inTheme(t, design, theme.id)}
                  />
                  <span>{name}</span>
                </button>
                <button
                  className="favorite"
                  type="button"
                  aria-pressed={active}
                  aria-label={t('Favorite ' + name, '收藏「' + name + '」', name + 'をお気に入りに追加', `รายการโปรด ${name}`)}
                  onClick={() => favorite(theme.id)}
                >
                  <Icon name="heart" size={18} />
                </button>
              </div>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
