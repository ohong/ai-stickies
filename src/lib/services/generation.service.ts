import { v5 as stableId } from 'uuid'
/**
 * Generation service for creating style previews
 * Orchestrates AI generation and storage
 */

import { createAdminClient } from '@/src/lib/supabase/admin'
import { generateJobImage } from './image-job.service'
import { resultToBase64, type ImageProvider } from '@/src/lib/ai/provider'
import { generateSimplePreviewPrompt } from '@/src/lib/services/prompt.service'
import { processForLine } from '@/src/lib/services/image-processing.service'
import { getStyleConfig } from '@/src/constants/styles'
import { storageConfig } from '@/src/lib/config'
import { getSignedUrl } from '@/src/lib/utils/storage'
import type { FidelityLevel, Language, StylePreview } from '@/src/types/database'

export interface GeneratePreviewsInput {
  generationId: string
  jobId: string
  leaseToken: string
  provider: ImageProvider
  sessionId: string
  uploadId: string
  storagePath: string
  styleDescription?: string
  personalContext?: string
  language: Language
}

export interface GeneratedPreview {
  id: string
  styleName: string
  fidelityLevel: FidelityLevel
  description: string
  previewUrl: string
}

export interface GeneratePreviewsResult {
  generationId: string
  previews: GeneratedPreview[]
}

/**
 * Generate the one portrait used as the reference for the paid set.
 */
export async function generateStylePreviews(
  input: GeneratePreviewsInput
): Promise<GeneratePreviewsResult> {
  const supabase = createAdminClient()

  const generationId = input.generationId
  // Get reference image from storage
  const { data: imageData, error: downloadError } = await supabase.storage
    .from(storageConfig.uploadBucket)
    .download(input.storagePath)

  if (downloadError || !imageData) {
    throw new Error(`Failed to download reference image: ${downloadError?.message}`)
  }

  // Convert to base64 for AI providers
  const arrayBuffer = await imageData.arrayBuffer()
  const referenceImageBase64 = Buffer.from(arrayBuffer).toString('base64')
  const mimeType = imageData.type || 'image/png'

  const preview = await generateSinglePreview({
    jobId: input.jobId,
    leaseToken: input.leaseToken,
    provider: input.provider,
    generationId,
    sessionId: input.sessionId,
    fidelityLevel: 'high',
    referenceImageBase64,
    mimeType,
    styleDescription: input.styleDescription,
    personalContext: input.personalContext,
  })
  return { generationId, previews: [preview] }
}

interface SinglePreviewInput {
  jobId: string
  leaseToken: string
  provider: ImageProvider
  generationId: string
  sessionId: string
  fidelityLevel: FidelityLevel
  referenceImageBase64: string
  mimeType: string
  styleDescription?: string
  personalContext?: string
}

/**
 * Generate a single style preview
 */
async function generateSinglePreview(
  input: SinglePreviewInput
): Promise<GeneratedPreview> {
  const supabase = createAdminClient()
  const styleConfig = getStyleConfig(input.fidelityLevel)

  const existing = await supabase.from('style_previews').select('id')
    .eq('generation_id', input.generationId).eq('fidelity_level', input.fidelityLevel).maybeSingle().throwOnError()
  if (existing.data) {
    const previews = await getGenerationPreviews(input.generationId)
    return previews.find(p => p.id === existing.data?.id)!
  }

  // Build prompt for this style
  const prompt = generateSimplePreviewPrompt({
    style: input.fidelityLevel,
    photoDescription: input.styleDescription || '',
    personalContext: input.personalContext,
  })

  const result = await generateJobImage(input.jobId, input.leaseToken, input.fidelityLevel, input.provider, {
    prompt,
    referenceImage: input.referenceImageBase64,
    referenceImageMimeType: input.mimeType,
  })

  // Convert result to base64, then process for LINE specs (resize + compress to fit bucket limit)
  const { data: imageBase64 } = await resultToBase64(result)
  const rawBuffer = Buffer.from(imageBase64, 'base64')
  const processedBuffer = await processForLine(rawBuffer)

  // Upload to storage
  const storagePath = `${input.sessionId}/previews/${input.generationId}/${input.fidelityLevel}.png`

  const { error: uploadError } = await supabase.storage
    .from(storageConfig.stickerBucket)
    .upload(storagePath, processedBuffer, {
      contentType: 'image/png',
      upsert: true,
    })

  if (uploadError) {
    throw new Error(`Failed to upload preview: ${uploadError.message}`)
  }

  // Create style_preview record
  const { data: preview, error: dbError } = await supabase
    .from('style_previews')
    .upsert({
      id: stableId(input.fidelityLevel,input.jobId),
      generation_id: input.generationId,
      style_name: styleConfig.name,
      fidelity_level: input.fidelityLevel,
      preview_storage_path: storagePath,
      description: styleConfig.description,
    })
    .select()
    .single()

  if (dbError || !preview) {
    throw new Error(`Failed to save preview record: ${dbError?.message}`)
  }

  return {
    id: preview.id,
    styleName: styleConfig.name,
    fidelityLevel: input.fidelityLevel,
    description: styleConfig.description,
    previewUrl: await getSignedUrl(supabase, storageConfig.stickerBucket, storagePath, 60 * 60),
  }
}

/**
 * Get previews for a generation
 */
export async function getGenerationPreviews(
  generationId: string
): Promise<GeneratedPreview[]> {
  const supabase = createAdminClient()

  const { data: previews, error } = await supabase
    .from('style_previews')
    .select('*')
    .eq('generation_id', generationId)

  if (error) {
    throw new Error(`Failed to fetch previews: ${error.message}`)
  }

  return Promise.all((previews ?? []).map(async (preview: StylePreview) => {
    return {
      id: preview.id,
      styleName: preview.style_name,
      fidelityLevel: preview.fidelity_level,
      description: preview.description ?? '',
      previewUrl: await getSignedUrl(
        supabase,
        storageConfig.stickerBucket,
        preview.preview_storage_path,
        60 * 60
      ),
    }
  }))
}

/**
 * Get generation with its previews
 */
export async function getGenerationWithPreviews(generationId: string) {
  const supabase = createAdminClient()

  const { data: generation, error: genError } = await supabase
    .from('generations')
    .select('*,sticker_packs(ready,style_preview_id)')
    .eq('id', generationId)
    .single()

  if (genError || !generation) {
    return null
  }

  const previews = await getGenerationPreviews(generationId)

  return {
    generation,
    previews,
  }
}
