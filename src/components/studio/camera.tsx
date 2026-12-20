'use client'

import { useCallback, useRef, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { Icon } from '@/app/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { surface } from '@/src/lib/studio/canvas'

export function Camera({
  take,
  fallback,
  close,
}: {
  take: (image: HTMLCanvasElement) => void
  fallback: () => void
  close: () => void
}) {
  const [selfie, flip] = useState(true)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  const video = useRef<HTMLVideoElement | null>(null)
  const { t } = useLocale()

  const attach = useCallback(
    (node: HTMLVideoElement | null) => {
      video.current = node
      if (!node) return
      let active = true
      let stream: MediaStream | undefined
      async function start() {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: selfie ? 'user' : 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
          audio: false,
        })
        if (!active || !node) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        node.srcObject = stream
        await node.play()
        if (active) setReady(true)
      }
      void start().catch(() => {
        stream?.getTracks().forEach(track => track.stop())
        if (active) setError(true)
      })
      return () => {
        active = false
        stream?.getTracks().forEach(track => track.stop())
        if (node) node.srcObject = null
      }
    },
    [selfie]
  )

  function capture() {
    const node = video.current
    if (!node?.videoWidth || !ready) return
    const square = Math.min(node.videoWidth, node.videoHeight)
    const size = Math.min(square, 1200)
    const ctx = surface(size, size)
    if (selfie) {
      ctx.translate(size, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(
      node,
      (node.videoWidth - square) / 2,
      (node.videoHeight - square) / 2,
      square,
      square,
      0,
      0,
      size,
      size
    )
    take(ctx.canvas)
  }
  return (
    <Dialog
      open
      onOpenChange={v => {
        if (!v) close()
      }}
    >
      <DialogContent className="camera-dialog">
        <DialogTitle className="heading text-2xl">{t('Take a photo', '拍照', '写真を撮る')}</DialogTitle>
        <DialogDescription className="text-base">
          {error
            ? t(
                'We couldn’t open your camera. Allow camera access or choose a photo.',
                '無法開啟相機。請允許相機權限，或選一張照片。',
                'カメラを使用できません。アクセスを許可するか、写真を選んでください。'
              )
            : t(
                'Keep your subject in the middle. A simple background works best.',
                '把主角放在中間，背景越簡單越好。',
                '主役を真ん中に。背景はシンプルな場所がおすすめです。'
              )}
        </DialogDescription>
        <div className="camera-preview" hidden={error}>
          <video ref={attach} muted autoPlay playsInline style={{ transform: selfie ? 'scaleX(-1)' : 'none' }} />
        </div>
        {!error && (
          <div className="flex flex-wrap gap-3 items-center justify-center">
            <button type="button" className="action" onClick={capture} disabled={!ready}>
              <Icon name="camera" />
              {t('Take photo', '拍一張', '撮影')}
            </button>
            <button
              type="button"
              className="quiet-action"
              onClick={() => {
                setReady(false)
                flip(!selfie)
              }}
            >
              <Icon name="retry" />
              {t('Flip camera', '切換鏡頭', 'カメラ切替')}
            </button>
          </div>
        )}
        <button type="button" className="text-link justify-center" onClick={fallback}>
          {t('Use phone camera or library', '用手機相機或相簿', '端末のカメラや写真を使う')}
        </button>
      </DialogContent>
    </Dialog>
  )
}
