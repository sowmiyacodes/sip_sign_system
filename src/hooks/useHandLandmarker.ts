import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision'
import { createHandLandmarker } from '../vision/handLandmarker'
import { MODEL_CONFIG } from '../config/modelConfig'

export type MediaPipeStatus = 'idle' | 'loading' | 'ready' | 'error'

export function useHandLandmarker(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
  maxHands: number,
  onResult: (result: HandLandmarkerResult) => void,
) {
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const frameRef = useRef<number | null>(null)
  const [status, setStatus] = useState<MediaPipeStatus>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function initialize() {
      setStatus('loading')
      setError('')
      try {
        landmarkerRef.current?.close()
        landmarkerRef.current = await createHandLandmarker(MODEL_CONFIG.handLandmarkerUrl, maxHands)
        if (cancelled) {
          landmarkerRef.current.close()
          return
        }
        setStatus('ready')
      } catch (cause) {
        if (!cancelled) {
          setStatus('error')
          setError(cause instanceof Error ? cause.message : 'MediaPipe initialization failed.')
        }
      }
    }

    void initialize()
    return () => {
      cancelled = true
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      landmarkerRef.current?.close()
      landmarkerRef.current = null
    }
  }, [maxHands])

  useEffect(() => {
    if (!active || status !== 'ready') {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      frameRef.current = null
      return
    }

    let lastTimestamp = -1
    const processFrame = () => {
      const video = videoRef.current
      const landmarker = landmarkerRef.current
      if (video && landmarker && video.readyState >= 2) {
        const timestamp = performance.now()
        if (timestamp !== lastTimestamp) {
          lastTimestamp = timestamp
          const result = landmarker.detectForVideo(video, timestamp)
          onResult(result)
        }
      }
      frameRef.current = requestAnimationFrame(processFrame)
    }

    frameRef.current = requestAnimationFrame(processFrame)
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
  }, [active, status, videoRef, onResult])

  return { status, error }
}
