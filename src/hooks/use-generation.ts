'use client'

import { useState, useCallback, useRef } from 'react'
import type { Language, Provider, FidelityLevel } from '@/src/types/database'
import { ApiError, parseApiResponse } from '@/src/lib/utils/http'

export interface GeneratedPreview {
  id: string
  styleName: string
  fidelityLevel: FidelityLevel
  description: string
  previewUrl: string
}

interface GeneratePreviewsOptions {
  styleDescription?: string
  personalContext?: string
  language: Language
  captions?: string[]
  provider?: Provider
}

interface GeneratePreviewsResponse {
  generationId: string
  previews?: GeneratedPreview[]
  remainingGenerations?: number
}

interface GenerationState {
  isGenerating: boolean
  generationId: string | null
  previews: GeneratedPreview[]
  error: string | null
  progress: number
  currentStyle: string | null
}

export function useGeneration(onLimit?: () => void) {
  const [state, setState] = useState<GenerationState>({
    isGenerating: false,
    generationId: null,
    previews: [],
    error: null,
    progress: 0,
    currentStyle: null,
  })

  const pending = useRef<{ key: string; id: string } | null>(null)
  const generatePreviews = useCallback(
    async (
      uploadId: string,
      options: GeneratePreviewsOptions
    ): Promise<GeneratePreviewsResponse | null> => {
      setState({
        isGenerating: true,
        generationId: null,
        previews: [],
        error: null,
        progress: 0,
        currentStyle: 'Preparing...',
      })

      try {
        const key = JSON.stringify([uploadId, options])
        let storageKey: string | undefined
        if (crypto.subtle) {
          const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
          storageKey = 'stickies-preview-' + Array.from(new Uint8Array(digest),byte => byte.toString(16).padStart(2,'0')).join('')
        }
        if (pending.current?.key !== key) {
          let id = crypto.randomUUID() as string
          try {
            if (storageKey) {
              id = sessionStorage.getItem(storageKey) || id
              sessionStorage.setItem(storageKey,id)
            }
          } catch { /* The in-memory ID still covers retries in this tab. */ }
          pending.current = {key,id}
        }
        const response = await fetch('/api/generate/previews', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            generationId: pending.current.id,
            uploadId,
            ...options,
          }),
        })

        const data = await parseApiResponse<GeneratePreviewsResponse>(
          response,
          'Generation failed'
        )

        setState({
          isGenerating: false,
          generationId: data.generationId,
          previews: data.previews ?? [],
          error: null,
          progress: 100,
          currentStyle: null,
        })

        if (storageKey) {
          try { sessionStorage.removeItem(storageKey) } catch { /* Storage may be disabled. */ }
        }
        pending.current = null
        return data
      } catch (err) {
        const exhausted = err instanceof ApiError && err.code === 'PREVIEW_LIMIT'
        if (exhausted) onLimit?.()
        const errorMessage = exhausted ? null : err instanceof ApiError && err.code === 'DAILY_BUDGET'
          ? err.code : err instanceof Error ? err.message : 'Generation failed'
        setState((prev) => ({
          ...prev,
          isGenerating: false,
          error: errorMessage,
          progress: 0,
          currentStyle: null,
        }))
        return null
      }
    },
    [onLimit]
  )

  const reset = useCallback(() => {
    setState({
      isGenerating: false,
      generationId: null,
      previews: [],
      error: null,
      progress: 0,
      currentStyle: null,
    })
  }, [])

  const clearError = useCallback(() => {
    setState((prev) => ({ ...prev, error: null }))
  }, [])

  return {
    ...state,
    generatePreviews,
    reset,
    clearError,
  }
}
