'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { storageConfig } from '@/src/lib/config'
import { createClient } from '@/src/lib/supabase/client'
import { ApiError, parseApiResponse } from '@/src/lib/utils/http'

export interface UploadedImage {
  id: string
  url: string
  filename: string
  size: number
}

interface UploadState {
  uploadedImage: UploadedImage | null
  uploadProgress: number
  isUploading: boolean
  error: string | null
}

interface UploadResponse {
  uploadId: string
  previewUrl: string
  sessionId: string
  remainingGenerations: number
}

interface InitiateUploadResponse {
  sessionId: string
  remainingGenerations: number
  signedUrl: string
  storagePath: string
  token: string
}

async function convertPhonePhoto(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .92))
    if (!jpeg) throw new Error()
    return new File([jpeg], file.name.replace(/\.hei[cf]$/i, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    throw new Error('This device cannot open HEIC images')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function useUpload(initialImage?: UploadedImage | null, onLimit?: () => void) {
  const changed = useRef(false)
  const [state, setState] = useState<UploadState>({
    uploadedImage: initialImage ?? null,
    uploadProgress: 0,
    isUploading: false,
    error: null,
  })

  useEffect(() => {
    if (!initialImage || changed.current) return
    setState((prev) => {
      if (prev.uploadedImage?.id === initialImage.id) {
        return prev
      }

      return {
        ...prev,
        uploadedImage: initialImage,
        uploadProgress: 100,
      }
    })
  }, [initialImage])

  const validateFile = useCallback((file: File): string | null => {
    // Check file type
    if (!storageConfig.allowedMimeTypes.includes(file.type)) {
      return 'Please upload a JPG, PNG, or WebP image'
    }

    // Check file size (convert MB to bytes)
    const maxSizeBytes = storageConfig.maxUploadSizeMb * 1024 * 1024
    if (file.size > maxSizeBytes) {
      return `File size must be less than ${storageConfig.maxUploadSizeMb}MB`
    }

    return null
  }, [])

  const uploadFile = useCallback(async (file: File): Promise<boolean> => {
    changed.current = true
    setState({
      uploadedImage: null,
      uploadProgress: 0,
      isUploading: true,
      error: null,
    })

    try {
      if (/^image\/hei[cf]$/i.test(file.type) || (!file.type && /\.hei[cf]$/i.test(file.name))) {
        file = await convertPhonePhoto(file)
      }
      const validationError = validateFile(file)
      if (validationError) throw new Error(validationError)

      const initResponse = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'initiate',
          fileName: file.name,
          mimeType: file.type,
          fileSize: file.size,
        }),
      })

      const initData = await parseApiResponse<InitiateUploadResponse>(
        initResponse,
        'Upload failed'
      )

      const supabase = createClient()
      const { error: uploadError } = await supabase.storage
        .from(storageConfig.uploadBucket)
        .uploadToSignedUrl(initData.storagePath, initData.token, file, {
          cacheControl: '3600',
          contentType: file.type,
        })

      if (uploadError) {
        throw new Error(uploadError.message || 'Upload failed')
      }

      const completeResponse = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'complete',
          storagePath: initData.storagePath,
          fileName: file.name,
          mimeType: file.type,
          fileSize: file.size,
        }),
      })

      const data = await parseApiResponse<UploadResponse>(
        completeResponse,
        'Upload failed'
      )

      setState({
        uploadedImage: {
          id: data.uploadId,
          url: data.previewUrl,
          filename: file.name,
          size: file.size,
        },
        uploadProgress: 100,
        isUploading: false,
        error: null,
      })

      return true
    } catch (err) {
      const exhausted = err instanceof ApiError && err.code === 'PREVIEW_LIMIT'
      if (exhausted) onLimit?.()
      setState(prev => ({
        ...prev,
        uploadProgress: 0,
        isUploading: false,
        error: exhausted ? null : err instanceof Error ? err.message : 'Upload failed',
      }))
      return false
    }
  }, [onLimit, validateFile])

  const clearUpload = useCallback(() => {
    changed.current = true
    setState({
      uploadedImage: null,
      uploadProgress: 0,
      isUploading: false,
      error: null,
    })
  }, [])

  const clearError = useCallback(() => {
    setState(prev => ({ ...prev, error: null }))
  }, [])

  return {
    ...state,
    uploadFile,
    clearUpload,
    clearError,
  }
}
