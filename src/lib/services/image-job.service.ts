import { pollNanoBananaTask, submitNanoBananaTask } from '../ai/nano-banana'
import { ImagePollPending } from '../ai/image-poll-pending'
import { ImageRequiresSupport } from '../ai/image-requires-support'
import type { ImageProvider } from '../ai/provider'
import { createAdminClient } from '../supabase/admin'
import {
  pollRunwayTask,
  submitRunwayTask,
  RunwayTaskError,
  type RunwayImageInput,
} from '../ai/runway'

export class ImageCapacityPending extends Error {
  constructor(public readonly resumeAt: Date) {
    super('Waiting for image capacity')
  }
}

export async function generateJobImage(
  jobId: string,
  leaseToken: string,
  slot: string,
  provider: ImageProvider,
  options: RunwayImageInput
) {
  const db = createAdminClient()
  const nanoBanana = provider === 'nano-banana-3'
  const submit = nanoBanana ? submitNanoBananaTask : submitRunwayTask
  const poll = nanoBanana ? pollNanoBananaTask : pollRunwayTask
  const maxAttempts = nanoBanana ? 1 : 2
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const key = { job_id: jobId, slot, attempt }
    const saved = await db
      .from('image_submissions')
      .select('task_id')
      .match(key)
      .maybeSingle()
      .throwOnError()
    let taskId: string
    if (saved.data) {
      if (!saved.data.task_id)
        throw new ImageRequiresSupport('Image submission was interrupted before confirmation')
      taskId = saved.data.task_id
    } else {
      // Reserve the submission before crossing the paid API boundary.
      const { data: admission } = await db.rpc('reserve_image_attempt', {
        p_job: jobId, p_token: leaseToken, p_slot: slot, p_attempt: attempt, p_provider: provider,
      }).throwOnError()
      if (admission === 'busy')
        throw new ImageCapacityPending(new Date(Date.now() + 10_000))
      if (typeof admission === 'string' && /^exhausted:\d+$/.test(admission))
        throw new ImageCapacityPending(new Date(Number(admission.split(':')[1]) * 1000))
      if (admission !== 'reserved') throw new Error('Image reservation failed')
      try {
        taskId = await submit(options)
        if (!taskId) throw new Error('Image submission did not return a task ID')
        await db
          .from('image_submissions')
          .update({ task_id: taskId })
          .match(key)
          .throwOnError()
      } catch (cause) {
        throw new ImageRequiresSupport('Image submission could not be confirmed', { cause })
      }
    }
    try {
      const result = await poll(taskId)
      const cost = 'usage' in result ? result.usage?.cost : undefined
      await db.from('image_spend').update({
        settled_at: new Date().toISOString(),
        reported_usd: typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? cost : null,
      }).match(key).throwOnError()
      return result
    } catch (error) {
      if (error instanceof ImagePollPending) {
        // A late slot in a large pack has its own timeout, independent of earlier slots.
        const { data } = await db.from('image_spend').select('submitted_at')
          .match(key).maybeSingle().throwOnError()
        throw new ImagePollPending(error.message, data?.submitted_at)
      }
      if (error instanceof RunwayTaskError || error instanceof ImageRequiresSupport)
        await db.from('image_spend').update({ settled_at: new Date().toISOString() })
          .match(key).throwOnError()
      if (!(error instanceof RunwayTaskError)) throw error
      if (attempt === maxAttempts || !error.failureCode.startsWith('INTERNAL.'))
        throw new ImageRequiresSupport('Runway reached a terminal task failure', { cause: error })
    }
  }
  throw new Error('Image generation failed')
}
