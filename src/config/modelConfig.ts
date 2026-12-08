export const MODEL_CONFIG = {
  sequenceLength: 30,
  landmarksPerHand: 21,
  coordinatesPerLandmark: 3,
  featuresPerHand: 63,
  featuresPerFrame: 126,
  modelInputShape: [1, 30, 126] as const,
  modelUrl: import.meta.env.VITE_GESTURE_MODEL_URL as string | undefined,
  handLandmarkerUrl: (import.meta.env.VITE_HAND_LANDMARKER_MODEL_URL as string | undefined)
    ?? 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
}
