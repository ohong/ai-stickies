'use client'

import Link from 'next/link'
import { useRef, useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { isLocale, siteLanguages } from '@/src/lib/locale'
import { useLocale } from '../locale-provider'
import { Brand, Icon } from '../brand'
import { useAvailability } from '../availability'
import { AuthButtons } from './auth-buttons'

export function LanguagePicker() {
  const { t, locale, switchLanguage } = useLocale()
  return (
    <label className="locale-picker">
      <Icon name="globe" size={19} />
      <span aria-hidden="true">{siteLanguages[locale]}</span>
      <Icon name="down" size={16} />
      <select value={locale} aria-label={t('Language', '語言', '言語')}
        onChange={event => {
          if (isLocale(event.target.value)) switchLanguage(event.target.value)
        }}>
        {Object.entries(siteLanguages).map(([value, label]) =>
          <option lang={value} key={value} value={value}>{label}</option>
        )}
      </select>
    </label>
  )
}

export function Header() {
  const { t } = useLocale()
  const { library } = useAvailability()
  const current = usePathname()
  const [open, setOpen] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    function outside(event: Event) {
      if (!nav.current?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <header className="site-header">
      <a href="#main-content" className="skip-link">{t('Skip to content', '跳到主要內容', '本文に移動')}</a>
      <nav ref={nav} className="site-nav" aria-label={t('Main', '主選單', 'メイン')}>
        <Brand />
        <div className="compact-picker"><LanguagePicker /></div>
        <button type="button" ref={trigger} className="menu-trigger" aria-label={t('Menu', '選單', 'メニュー')}
          aria-expanded={open} aria-controls="navigation" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'close' : 'menu'} size={24} />
        </button>
        <div className="site-links" id="navigation" data-open={open} onClick={e => {
          if ((e.target as Element).closest('a')) setOpen(false)
        }}>
          <div className="page-links">
            {current === '/' || isLocale(current.slice(1)) ? (
              <>
                <Link href="#features">{t('How it works', '製作教學', '使い方')}</Link>
                <Link href="#themes">{t('Themes','主題','テーマ')}</Link>
                <Link href="#examples">{t('Examples', '貼圖範例', '作例')}</Link>
              </>
            ) : <Link href="/create">{t('Create', '製作貼圖', 'スタンプを作る')}</Link>}
            <Link href="/line">{t('My LINE images', '我的 LINE 圖片', 'LINE用の画像', 'รูปสำหรับ LINE')}</Link>
            <Link href="/pricing">{t('Pricing', '價格', '料金')}</Link>
            {(!library || (current !== '/' && !isLocale(current.slice(1)))) &&
              <Link href="/collection">{t('My album','我的相簿','マイアルバム')}</Link>}
            {library && <Link href="/history">{t('My stickers', '我的貼圖', 'マイスタンプ')}</Link>}
          </div>
          <div className="wide-picker"><LanguagePicker /></div>
          {library && <AuthButtons />}
        </div>
      </nav>
    </header>
  )
}
