'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { parseApiResponse } from '@/src/lib/utils/http'

interface GenerationHistoryItem {
  cover?: string
  generationId: string
  createdAt: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  stage?: 'previews' | 'packs' | 'checkout'
  styleCount?: number
}

interface SessionState {
  checkoutAvailable: boolean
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
  data?: Omit<SessionState, 'isLoading' | 'error'>
  error?: string
}

const initialState: SessionState = {
  checkoutAvailable: false,
  sessionId: null,
  generationCount: 0,
  remainingGenerations: 10,
  maxGenerations: 10,
  history: [],
  latestUpload: null,
  isLoading: true,
  error: null,
}

export function useSession(withImages = false) {
  const [state, setState] = useState<SessionState>(initialState)

  const requestNumber = useRef(0)
  const invalidate = useCallback(() => { requestNumber.current++ }, [])
  const fetchSession = useCallback(async () => {
    const current = ++requestNumber.current
    setState((prev) => ({ ...prev, isLoading: true, error: null }))

    try {
      const response = await fetch(withImages ? '/api/session?images=1' : '/api/session')
      const json = await parseApiResponse<SessionResponse>(
        response,
        'Failed to fetch session'
      )

      if (requestNumber.current !== current) return
      if (!json.success || !json.data) {
        throw new Error(json.error ?? 'Failed to fetch session')
      }

      setState({ ...json.data, isLoading: false, error: null })
    } catch (err) {
      if (requestNumber.current !== current) return
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: err instanceof Error ? err.message : 'Unknown error',
      }))
    }
  }, [withImages])

  useEffect(() => {
    // The header reloads private pages on account changes. Repeated SIGNED_IN events must preserve drafts.
    void fetchSession()
    return invalidate
  }, [fetchSession, invalidate])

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
