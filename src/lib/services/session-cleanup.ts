import { createAdminClient } from '@/src/lib/supabase/admin'
import { sessionConfig, storageConfig } from '@/src/lib/config'

interface CleanupResult {
  deletedCount: number
  error: string | null
}

/**
 * Clean up sessions older than configured TTL
 * Can be called via cron job or on-demand
 */
export async function cleanupExpiredSessions(): Promise<CleanupResult> {
  const supabase = createAdminClient()

  // Calculate cutoff date
  const cutoffDate = new Date()
  cutoffDate.setDate(cutoffDate.getDate() - sessionConfig.sessionTtlDays)

  try {
    // claim_abandoned_uploads returns at most 100 files. LINE transfers reserve two files each.
    let previousFirstPath: string | undefined
    for (;;) {
      const { data } = await supabase.rpc('claim_abandoned_uploads').throwOnError()
      const paths = (data as { storage_path: string }[]).map(row => row.storage_path)
      if (!paths.length) break
      if (paths[0] === previousFirstPath) throw new Error('Abandoned upload cleanup made no progress')
      previousFirstPath = paths[0]
      await removeStoragePaths(storageConfig.uploadBucket, paths)
      // PostgREST sends the paths in the URL. A hundred encoded upload paths exceed 8 KiB.
      for (let i = 0; i < paths.length; i += 50) {
        await supabase.from('pending_uploads').delete().in('storage_path', paths.slice(i, i + 50)).throwOnError()
      }
      if (paths.length < 100) break
    }
    const { data: candidates, error: candidateError } = await supabase.rpc('claim_expired_sessions', { p_cutoff: cutoffDate.toISOString() })

    if (candidateError) {
      return {
        deletedCount: 0,
        error: candidateError.message,
      }
    }

    const candidateIds: string[] = candidates ?? []
    if (candidateIds.length === 0) {
      return {
        deletedCount: 0,
        error: null,
      }
    }

    await removeStorageForSessions(candidateIds)

    const { error } = await supabase
      .from('sessions')
      .delete()
      .in('id', candidateIds)

    if (error) {
      return {
        deletedCount: 0,
        error: error.message,
      }
    }

    return {
      deletedCount: candidateIds.length,
      error: null,
    }
  } catch (err) {
    return {
      deletedCount: 0,
      error: err instanceof Error ? err.message : 'Unknown error during cleanup',
    }
  }
}

/**
 * Get stats about sessions for monitoring
 */
export async function getSessionStats(): Promise<{
  totalSessions: number
  activeSessions: number
  expiredSessions: number
  error: string | null
}> {
  const supabase = createAdminClient()

  const cutoffDate = new Date()
  cutoffDate.setDate(cutoffDate.getDate() - sessionConfig.sessionTtlDays)

  try {
    const [totalResult, expiredResult] = await Promise.all([
      supabase.from('sessions').select('*', { count: 'exact', head: true }),
      supabase
        .from('sessions')
        .select('*', { count: 'exact', head: true })
        .lt('last_active_at', cutoffDate.toISOString())
        .is('user_id', null),
    ])

    const total = totalResult.count ?? 0
    const expired = expiredResult.count ?? 0

    return {
      totalSessions: total,
      activeSessions: total - expired,
      expiredSessions: expired,
      error: null,
    }
  } catch (err) {
    return {
      totalSessions: 0,
      activeSessions: 0,
      expiredSessions: 0,
      error: err instanceof Error ? err.message : 'Unknown error',
    }
  }
}

async function removeStorageForSessions(sessionIds: string[]): Promise<void> {
  const supabase = createAdminClient()

  for (const bucket of [storageConfig.uploadBucket, storageConfig.stickerBucket]) {
    let previousFirstPath: string | undefined
    while (true) {
      const { data } = await supabase
        .rpc('claimed_session_objects', { p_sessions: sessionIds, p_bucket: bucket })
        .throwOnError()
      const paths = (data as { path: string }[]).map(row => row.path)
      if (!paths.length) break
      if (paths[0] === previousFirstPath) {
        throw new Error(`Storage cleanup made no progress in ${bucket}`)
      }
      previousFirstPath = paths[0]
      await removeStoragePaths(bucket, paths)
    }
  }
}

async function removeStoragePaths(bucket: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return

  const supabase = createAdminClient()
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100)
    const { error } = await supabase.storage.from(bucket).remove(chunk)
    if (error) {
      throw new Error(`Failed to remove storage paths from ${bucket}: ${error.message}`)
    }
  }
}
