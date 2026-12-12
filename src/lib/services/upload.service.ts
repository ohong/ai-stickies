import sharp from 'sharp'
import { createAdminClient } from '@/src/lib/supabase/admin'
import { storageConfig } from '@/src/lib/config'
import { getSignedUrl } from '@/src/lib/utils/storage'
import { getOrCreateSession, getSessionFromCookie, setSessionCookie } from '@/src/lib/services/session.service'
import type { Session, Upload } from '@/src/types/database'

interface UploadMetadata {
  fileName: string
  mimeType: string
  fileSize: number
}

interface FinalizeUploadInput extends UploadMetadata {
  storagePath: string
}

interface SessionContext {
  session: Session
  sessionId: string
  supabase: ReturnType<typeof createAdminClient>
}

export interface InitiateUploadResult {
  sessionId: string
  remainingGenerations: number
  signedUrl: string
  storagePath: string
  token: string
}

export interface CompleteUploadResult {
  uploadId: string
  previewUrl: string
  sessionId: string
  remainingGenerations: number
}

export class UploadServiceError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message)
    this.name = 'UploadServiceError'
  }
}

function validateUploadMetadata({ fileSize, mimeType, fileName }: UploadMetadata): void {
  if (!Number.isSafeInteger(fileSize) || fileSize < 1 || typeof fileName !== 'string' || !fileName.trim()) {
    throw new UploadServiceError('Invalid image details', 400)
  }
  if (!storageConfig.allowedMimeTypes.includes(mimeType)) {
    throw new UploadServiceError(
      'Invalid file type. Please upload a JPG, PNG, or WebP image.',
      400
    )
  }

  const maxSizeBytes = storageConfig.maxUploadSizeMb * 1024 * 1024
  if (fileSize > maxSizeBytes) {
    throw new UploadServiceError(
      `File size must be less than ${storageConfig.maxUploadSizeMb}MB`,
      400
    )
  }
}

async function checkImage(bytes: Uint8Array, mimeType: string) {
  try {
    const image = sharp(bytes, { limitInputPixels: 80_000_000 })
    const { format } = await image.metadata()
    if ('image/' + format !== mimeType) throw new Error('Mismatched photo format')
    await image.resize(2, 2).raw().toBuffer()
  } catch {
    throw new UploadServiceError('Invalid image. Choose a readable JPG, PNG, or WebP photo.', 400)
  }
}

function inferExtension(fileName: string, mimeType: string): string {
  const rawExtension = fileName.split('.').pop()
  const fromName = rawExtension
    ? rawExtension.toLowerCase().replace(/[^a-z0-9]/g, '')
    : undefined

  if (fromName) {
    return fromName
  }

  switch (mimeType) {
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
    default:
      return 'jpg'
  }
}

async function getOrCreateSessionContext(): Promise<SessionContext> {
  const supabase = createAdminClient()
  const session = await getOrCreateSession()

  return {
    session,
    sessionId: session.id,
    supabase,
  }
}

async function getSessionContextFromCookie(): Promise<SessionContext> {
  const session = await getSessionFromCookie()

  if (!session) {
    throw new UploadServiceError('No session found', 401)
  }

  const supabase = createAdminClient()
  const sessionId = session.id

  await setSessionCookie(sessionId)

  return {
    session,
    sessionId,
    supabase,
  }
}

function getRemainingGenerations(session: Session): number {
  return session.max_generations - session.generation_count
}

function assertRemainingGenerations(session: Session): number {
  const remaining = getRemainingGenerations(session)

  if (remaining <= 0) {
    throw new UploadServiceError('No generations remaining in this session', 403, 'PREVIEW_LIMIT')
  }

  return remaining
}

function createStoragePath(sessionId: string, metadata: UploadMetadata): string {
  const timestamp = crypto.randomUUID()
  const extension = inferExtension(metadata.fileName, metadata.mimeType)
  return `${sessionId}/${timestamp}.${extension}`
}

async function ensureUploadExists(
  supabase: ReturnType<typeof createAdminClient>,
  storagePath: string
): Promise<void> {
  const lastSlashIndex = storagePath.lastIndexOf('/')
  const folder = lastSlashIndex >= 0 ? storagePath.slice(0, lastSlashIndex) : ''
  const fileName = lastSlashIndex >= 0 ? storagePath.slice(lastSlashIndex + 1) : storagePath

  const { data, error } = await supabase.storage
    .from(storageConfig.uploadBucket)
    .list(folder, { limit: 10, search: fileName })

  if (error) {
    throw new UploadServiceError('Failed to verify uploaded file', 500)
  }

  const fileExists = data?.some(file => file.name === fileName)
  if (!fileExists) {
    throw new UploadServiceError('Uploaded file not found', 404)
  }
}

async function getStoredObjectMetadata(
  supabase: ReturnType<typeof createAdminClient>,
  storagePath: string,
  fallbackMimeType: string
): Promise<{ mimeType: string; fileSize: number }> {
  const { data, error } = await supabase.storage
    .from(storageConfig.uploadBucket)
    .download(storagePath)

  if (error || !data) {
    throw new UploadServiceError('Failed to verify uploaded file metadata', 500)
  }

  const mimeType = data.type || fallbackMimeType
  const fileSize = data.size

  validateUploadMetadata({
    fileName: storagePath,
    mimeType,
    fileSize,
  })

  await checkImage(new Uint8Array(await data.arrayBuffer()), mimeType)
  return { mimeType, fileSize }
}

async function getExistingUpload(
  supabase: ReturnType<typeof createAdminClient>,
  sessionId: string,
  storagePath: string
): Promise<Upload | null> {
  const { data, error } = await supabase
    .from('uploads')
    .select('*')
    .eq('session_id', sessionId)
    .eq('storage_path', storagePath)
    .maybeSingle()

  if (error) {
    throw new UploadServiceError('Failed to verify upload record', 500)
  }

  return data
}

async function updateSessionActivity(
  supabase: ReturnType<typeof createAdminClient>,
  sessionId: string
): Promise<void> {
  await supabase
    .from('sessions')
    .update({ last_active_at: new Date().toISOString() })
    .eq('id', sessionId)
}

async function buildUploadResponse(
  session: Session,
  sessionId: string,
  uploadId: string,
  storagePath: string,
  supabase: ReturnType<typeof createAdminClient>
): Promise<CompleteUploadResult> {
  return {
    uploadId,
    previewUrl: await getSignedUrl(supabase, storageConfig.uploadBucket, storagePath, 60 * 60),
    sessionId,
    remainingGenerations: getRemainingGenerations(session),
  }
}

async function persistUploadRecord(
  context: SessionContext,
  input: FinalizeUploadInput,
  options: { verifyObject: boolean; removeOnInsertFailure: boolean }
): Promise<CompleteUploadResult> {
  const { session, sessionId, supabase } = context

  if (typeof input.storagePath !== 'string' || !input.storagePath.startsWith(`${sessionId}/`)) {
    throw new UploadServiceError('Invalid upload path', 403)
  }

  const existingUpload = await getExistingUpload(supabase, sessionId, input.storagePath)
  if (existingUpload) {
    await updateSessionActivity(supabase, sessionId)
    return await buildUploadResponse(
      session,
      sessionId,
      existingUpload.id,
      input.storagePath,
      supabase
    )
  }

  let verifiedMetadata: Pick<FinalizeUploadInput, 'mimeType' | 'fileSize'> = {
    mimeType: input.mimeType,
    fileSize: input.fileSize,
  }

  if (options.verifyObject) {
    await ensureUploadExists(supabase, input.storagePath)
    verifiedMetadata = await getStoredObjectMetadata(
      supabase,
      input.storagePath,
      input.mimeType
    )
  }

  const { data: upload, error } = await supabase
    .from('uploads')
    .insert({
      session_id: sessionId,
      storage_path: input.storagePath,
      original_filename: input.fileName,
      mime_type: verifiedMetadata.mimeType,
      size_bytes: verifiedMetadata.fileSize,
    })
    .select()
    .single()

  if (error || !upload) {
    if (error?.code === '23505') {
      const saved = await getExistingUpload(supabase,sessionId,input.storagePath)
      if (saved) return buildUploadResponse(session,sessionId,saved.id,input.storagePath,supabase)
    }
    if (options.removeOnInsertFailure && error?.code === 'P0001') {
      await supabase.storage.from(storageConfig.uploadBucket).remove([input.storagePath])
    }

    throw new UploadServiceError('Failed to save upload record', 500)
  }

  await updateSessionActivity(supabase, sessionId)

  return await buildUploadResponse(session, sessionId, upload.id, input.storagePath, supabase)
}

export async function initiateUpload(
  metadata: UploadMetadata
): Promise<InitiateUploadResult> {
  validateUploadMetadata(metadata)

  const context = await getOrCreateSessionContext()
  const remainingGenerations = assertRemainingGenerations(context.session)
  const storagePath = createStoragePath(context.sessionId, metadata)

  await context.supabase.from('pending_uploads').insert({ storage_path: storagePath }).throwOnError()

  const { data, error } = await context.supabase.storage
    .from(storageConfig.uploadBucket)
    .createSignedUploadUrl(storagePath)

  if (error || !data) {
    throw new UploadServiceError('Failed to prepare upload', 500)
  }

  return {
    sessionId: context.sessionId,
    remainingGenerations,
    signedUrl: data.signedUrl,
    storagePath: data.path,
    token: data.token,
  }
}

export async function completeUpload(
  input: FinalizeUploadInput
): Promise<CompleteUploadResult> {
  validateUploadMetadata(input)

  const context = await getSessionContextFromCookie()

  return persistUploadRecord(context, input, {
    verifyObject: true,
    removeOnInsertFailure: true,
  })
}

export async function uploadFile(file: File): Promise<CompleteUploadResult> {
  validateUploadMetadata({
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
  })

  const context = await getOrCreateSessionContext()
  assertRemainingGenerations(context.session)

  const storagePath = createStoragePath(context.sessionId, {
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
  })

  const arrayBuffer = await file.arrayBuffer()
  const buffer = new Uint8Array(arrayBuffer)
  await checkImage(buffer, file.type)
  await context.supabase.from('pending_uploads').insert({storage_path:storagePath}).throwOnError()

  const { error } = await context.supabase.storage
    .from(storageConfig.uploadBucket)
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
    })

  if (error) {
    throw new UploadServiceError('Failed to upload file', 500)
  }

  return persistUploadRecord(
    context,
    {
      storagePath,
      fileName: file.name,
      mimeType: file.type,
      fileSize: file.size,
    },
    {
      verifyObject: false,
      removeOnInsertFailure: true,
    }
  )
}
