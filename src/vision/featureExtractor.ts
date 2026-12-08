import type { Landmark3D, LandmarkFrame } from '../types/landmarks'

export const FEATURE_FRAME_SIZE = 126

export function extractFeatureVector(frame: LandmarkFrame): number[] {
  const result = new Array<number>(FEATURE_FRAME_SIZE).fill(0)
  appendHand(result, frame.Left, 0)
  appendHand(result, frame.Right, 63)
  return result
}

function appendHand(output: number[], landmarks: Landmark3D[] | null, offset: number): void {
  if (!landmarks) return
  for (let index = 0; index < 21; index += 1) {
    const landmark = landmarks[index]
    if (!landmark) continue
    const base = offset + index * 3
    output[base] = Number.isFinite(landmark.x) ? landmark.x : 0
    output[base + 1] = Number.isFinite(landmark.y) ? landmark.y : 0
    output[base + 2] = Number.isFinite(landmark.z) ? landmark.z : 0
  }
}
