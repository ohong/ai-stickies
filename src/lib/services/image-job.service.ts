import { pollNanoBananaTask, submitNanoBananaTask } from '../ai/nano-banana'
import { ImageRequiresSupport } from '../ai/image-requires-support'
import type { ImageProvider } from '../ai/provider'
import { createAdminClient } from '../supabase/admin'
import {
  pollRunwayTask,
  submitRunwayTask,
  RunwayTaskError,
  type RunwayImageInput,
} from '../ai/runway'

export async function generateJobImage(
  jobId: string,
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
      await db.from('image_submissions').insert(key).throwOnError()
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
      return await poll(taskId)
    } catch (error) {
      if (!(error instanceof RunwayTaskError)) throw error
      if (attempt === maxAttempts || !error.failureCode.startsWith('INTERNAL.'))
        throw new ImageRequiresSupport('Runway reached a terminal task failure', { cause: error })
    }
  }
  throw new Error('Image generation failed')
}
