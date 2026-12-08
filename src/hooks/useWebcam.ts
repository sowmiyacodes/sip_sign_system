import { useCallback, useEffect, useRef, useState } from 'react'
import { WebcamSource } from '../services/webcamSource'
import type { VideoSourceStatus } from '../types/video'

export function useWebcam(width: number, height: number) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const sourceRef = useRef<WebcamSource | null>(null)
  const [status, setStatus] = useState<VideoSourceStatus>({ state: 'idle', message: 'Camera stopped' })

  const start = useCallback(async () => {
    if (!videoRef.current) return
    setStatus({ state: 'starting', message: 'Requesting camera permission...' })
    try {
      sourceRef.current = new WebcamSource(videoRef.current, { width, height, facingMode: 'user' })
      await sourceRef.current.start()
      setStatus({ state: 'active', message: 'Camera connected' })
    } catch (error) {
      const message = error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Camera permission denied.'
        : error instanceof Error
          ? error.message
          : 'Unable to start the camera.'
      setStatus({ state: 'error', message })
    }
  }, [width, height])

  const stop = useCallback(() => {
    sourceRef.current?.stop()
    sourceRef.current = null
    setStatus({ state: 'stopping', message: 'Camera stopped' })
  }, [])

  useEffect(() => () => {
    sourceRef.current?.stop()
  }, [])

  return { videoRef, status, start, stop }
}
