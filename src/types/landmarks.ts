export interface Landmark3D {
  x: number
  y: number
  z: number
}

export interface DetectedHand {
  handedness: 'Left' | 'Right'
  landmarks: Landmark3D[]
}

export type LandmarkFrame = {
  Left: Landmark3D[] | null
  Right: Landmark3D[] | null
}
