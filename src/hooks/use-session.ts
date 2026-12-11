'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { createClient } from '@/src/lib/supabase/client'
import { parseApiResponse } from '@/src/lib/utils/http'

interface GenerationHistoryItem {
  generationId: string
  createdAt: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  stage?: 'previews' | 'packs'
  styleCount?: number
}

interface SessionState {
  signedIn?: boolean
  resetsAt?: string | null
  sessionId: string | null
  generationCount: number
  remainingGenerations: number
  maxGenerations: number
  history: GenerationHistoryItem[]
  latestUpload: LatestUpload | null
  isLoading: boolean
  error: string | null
}

export interface LatestUpload {
  uploadId: string
  previewUrl: string
  filename: string
  sizeBytes: number
}

interface SessionResponse {
  success: boolean
  data?: {
    signedIn?: boolean
    resetsAt?: string | null
    sessionId: string
    generationCount: number
    remainingGenerations: number
    maxGenerations: number
    history: GenerationHistoryItem[]
    latestUpload: LatestUpload | null
  }
  error?: string
}

const initialState: SessionState = {
  sessionId: null,
  generationCount: 0,
  remainingGenerations: 10,
  maxGenerations: 10,
  history: [],
  latestUpload: null,
  isLoading: true,
  error: null,
}

export function useSession() {
  const [state, setState] = useState<SessionState>(initialState)

  const requestNumber = useRef(0)
  const invalidate = useCallback(() => { requestNumber.current++ }, [])
  const fetchSession = useCallback(async () => {
    const current = ++requestNumber.current
    setState((prev) => ({ ...prev, isLoading: true, error: null }))

    try {
      const response = await fetch('/api/session')
      const json = await parseApiResponse<SessionResponse>(
        response,
        'Failed to fetch session'
      )

      if (requestNumber.current !== current) return
      if (!json.success || !json.data) {
        throw new Error(json.error ?? 'Failed to fetch session')
      }

      // Update local state
      setState({
        sessionId: json.data.sessionId,
        signedIn: json.data.signedIn,
        resetsAt: json.data.resetsAt,
        generationCount: json.data.generationCount,
        remainingGenerations: json.data.remainingGenerations,
        maxGenerations: json.data.maxGenerations,
        history: json.data.history,
        latestUpload: json.data.latestUpload,
        isLoading: false,
        error: null,
      })

    } catch (err) {
      if (requestNumber.current !== current) return
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: err instanceof Error ? err.message : 'Unknown error',
      }))
    }
  }, [])

  useEffect(() => {
    // Re-fetch session when auth state changes (e.g., after login/migration)
    const supabase = createClient()
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') {
        setState(initialState)
        void fetchSession()
      }
    })

    void fetchSession()
    return () => {
      invalidate()
      subscription.unsubscribe()
    }
  }, [fetchSession,invalidate])

  const refresh = useCallback(() => {
    fetchSession()
  }, [fetchSession])

  // Optimistic update for UI responsiveness
  const decrementGenerations = useCallback(() => {
    setState((prev) => {
      const newRemaining = Math.max(0, prev.remainingGenerations - 1)
      return {
        ...prev,
        generationCount: prev.generationCount + 1,
        remainingGenerations: newRemaining,
      }
    })
  }, [])

  return {
    ...state,
    refresh,
    decrementGenerations,
    canGenerate: !state.error && state.remainingGenerations > 0,
  }
}
