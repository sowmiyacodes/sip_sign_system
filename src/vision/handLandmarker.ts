import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

export async function createHandLandmarker(modelUrl: string, maxHands: number): Promise<HandLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm',
  )

  return HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: modelUrl,
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numHands: maxHands,
  })
}
