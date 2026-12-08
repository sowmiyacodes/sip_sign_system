import { useEffect, useRef } from 'react'
import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'
import { Box } from '@mui/material'

interface Props {
  video: HTMLVideoElement | null
  result: HandLandmarkerResult | null
}

export function HandLandmarkOverlay({ video, result }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    canvas.width = video?.videoWidth || 1280
    canvas.height = video?.videoHeight || 720
    context.clearRect(0, 0, canvas.width, canvas.height)

    if (!result) return
    const connectionPairs = [
      [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
      [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17],
    ]

    result.landmarks.forEach((landmarks) => {
      context.fillStyle = '#22d3ee'
      context.strokeStyle = '#f59e0b'
      context.lineWidth = 2
      connectionPairs.forEach(([start, end]) => {
        const a = landmarks[start]
        const b = landmarks[end]
        context.beginPath()
        context.moveTo(a.x * canvas.width, a.y * canvas.height)
        context.lineTo(b.x * canvas.width, b.y * canvas.height)
        context.stroke()
      })
      landmarks.forEach((point) => {
        context.beginPath()
        context.arc(point.x * canvas.width, point.y * canvas.height, 3, 0, Math.PI * 2)
        context.fill()
      })
    })
  }, [result, video])

  return (
    <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />
    </Box>
  )
}
