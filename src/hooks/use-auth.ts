'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/src/lib/supabase/client'
import type { User } from '@supabase/supabase-js'

const accountKey = 'stickies-account-change'

export function notifyAccountChange() {
  try { localStorage.setItem(accountKey, crypto.randomUUID()) } catch { /* Storage may be disabled. */ }
}

export function useAuth() {
  const [user, setUser] = useState<User | null>()
  useEffect(() => {
    const { auth } = createClient()
    let current: string | null | undefined
    let mounted = true
    function update(next: User | null) {
      if (!mounted) return
      if (current !== undefined && (next?.id ?? null) !== current && /^\/(create|history|characters)(\/|$)/.test(location.pathname)) {
        window.location.reload()
        return
      }
      current = next?.id ?? null
      setUser(next)
    }
    const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
      update(session?.user ?? null)
      // Magic-link callbacks set cookies on the server before the destination page mounts.
      if (mounted && event === 'INITIAL_SESSION' && session?.user) notifyAccountChange()
    })

    // Server-side sign-out clears cookies without notifying other browser tabs.
    function storage(event: StorageEvent) {
      if (event.key === accountKey) checkAccount()
    }
    function checkAccount() {
      if (document.hidden) return
      void auth.getSession().then(({ data }) => update(data.session?.user ?? null))
    }
    window.addEventListener('storage', storage)
    window.addEventListener('pageshow', checkAccount)
    window.addEventListener('focus', checkAccount)
    document.addEventListener('visibilitychange', checkAccount)
    return () => {
      mounted = false
      subscription.unsubscribe()
      window.removeEventListener('storage', storage)
      window.removeEventListener('pageshow', checkAccount)
      window.removeEventListener('focus', checkAccount)
      document.removeEventListener('visibilitychange', checkAccount)
    }
  }, [])

  const signOut = useCallback(async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' })
    if (!response.ok) throw new Error('Could not sign out. Please try again.')
    notifyAccountChange()
    window.location.replace('/')
    setUser(null)
  }, [])

  return { user: user ?? null, isLoading: user === undefined, signOut, isAuthenticated: !!user }
}
