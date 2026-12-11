'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

export function SendSticker({ url, name }: { url: string; name: string }) {
  const [file, setFile] = useState<File>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error()
        const blob = await response.blob()
        if (!controller.signal.aborted)
          setFile(new File([blob], name + '.png', { type: 'image/png' }))
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load the sticker.')
      })
    return () => controller.abort()
  }, [url, name])

  const native = file && navigator.canShare?.({ files: [file] })
  async function send() {
    if (!file) return
    try {
      if (native) await navigator.share({ files: [file] })
      else {
        const href = URL.createObjectURL(file)
        const link = document.createElement('a')
        link.href = href
        link.download = file.name
        link.click()
        setTimeout(() => URL.revokeObjectURL(href), 1000)
      }
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError'))
        setError('Could not share the sticker.')
    }
  }
  return (
    <div>
      <Button variant="outline" disabled={!file} onClick={send}>
        {native ? 'Send sticker' : 'Save PNG'}
      </Button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
