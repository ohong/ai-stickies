'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { emailSignInMode } from '@/src/lib/config'
import { useAuth } from '@/src/hooks/use-auth'
import { useLocale } from '../locale-provider'

export function AuthButtons() {
  const { t } = useLocale()
  const pathname = usePathname()
  const { user, isLoading, signOut } = useAuth()
  const [error, setError] = useState(false)

  if (isLoading) return <div className="w-20 h-11" />
  if (!user && (pathname === '/login' || emailSignInMode() === 'off')) return null
  if (!user) return <Link className="account-link" href="/login">{t('Sign in', '登入', 'ログイン')}</Link>

  return (
    <div className="relative">
      <button type="button" className="account-link" onClick={() => signOut().catch(() => setError(true))}>
        {t('Sign out', '登出', 'ログアウト')}
      </button>
      {error && <p role="alert" className="absolute right-0 mt-2 w-48 rounded-xl bg-white p-3 text-destructive">
        {t('Could not sign out. Please try again.', '登出失敗，請再試一次。', 'ログアウトできませんでした。もう一度お試しください。')}
      </p>}
    </div>
  )
}
