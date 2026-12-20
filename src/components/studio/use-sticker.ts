import { useEffect, useState } from 'react'
import { renderSticker } from '@/src/lib/studio/line-export'
import type { Subject, Design } from '@/src/lib/studio/paint'

export function useSticker(subject: Subject, design: Design) {
  const [output, setOutput] = useState<{ subject: Subject; key: string; file?: Blob; revision: number }>()
  const key = JSON.stringify(design)

  useEffect(() => {
    let active = true
    async function render() {
      await document.fonts.ready
      if (!active) return
      const file = await renderSticker(subject, JSON.parse(key))
      if (active) setOutput(old => ({ key, subject, file, revision: (old?.revision ?? 0) + 1 }))
    }
    const timer = setTimeout(
      () =>
        render().catch(() => {
          if (active) setOutput(old => ({ key, subject, revision: (old?.revision ?? 0) + 1 }))
        }),
      40
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [subject, key])

  // Retain the last preview while typing, but only allow sharing the exact current design.
  const current = output?.subject === subject && output.key === key
  const file = current ? output.file : undefined
  const preview = output?.subject === subject ? output.file : undefined
  return { file, preview, key: output?.revision ?? 0, failed: current && !file }
}
