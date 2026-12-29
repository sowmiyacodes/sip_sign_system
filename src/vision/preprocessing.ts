import { FEATURE_FRAME_SIZE } from './featureExtractor'

export const PREPROCESSING_VERSION = 'hand-wrist-relative-v1'
const HAND_FEATURE_SIZE = 63
const LANDMARK_COUNT = 21

export interface PreprocessingConfig {
  mode: 'wrist-relative'
}

export const DEFAULT_PREPROCESSING: PreprocessingConfig = { mode: 'wrist-relative' }

export function preprocessFeatureVector(
  featureVector: number[],
  config: PreprocessingConfig = DEFAULT_PREPROCESSING,
): number[] {
  if (featureVector.length !== FEATURE_FRAME_SIZE) {
    throw new Error(`Expected ${FEATURE_FRAME_SIZE} features, received ${featureVector.length}.`)
  }

  const result = featureVector.map((value) => (Number.isFinite(value) ? value : 0))
  if (config.mode !== 'wrist-relative') return result

  normalizeHand(result, 0)
  normalizeHand(result, HAND_FEATURE_SIZE)
  return result
}

export function preprocessSequence(
  sequence: number[][],
  config: PreprocessingConfig = DEFAULT_PREPROCESSING,
): number[][] {
  return sequence.map((frame) => preprocessFeatureVector(frame, config))
}

function normalizeHand(features: number[], offset: number): void {
  const hand = features.slice(offset, offset + HAND_FEATURE_SIZE)
  if (hand.every((value) => value === 0)) return

  const wrist = hand.slice(0, 3)
  const scalePoint = hand.slice(27, 30)
  const scale = Math.hypot(
    scalePoint[0] - wrist[0],
    scalePoint[1] - wrist[1],
    scalePoint[2] - wrist[2],
  )
  const denominator = scale > Number.EPSILON ? scale : 1

  for (let landmark = 0; landmark < LANDMARK_COUNT; landmark += 1) {
    const base = offset + landmark * 3
    features[base] = (features[base] - wrist[0]) / denominator
    features[base + 1] = (features[base + 1] - wrist[1]) / denominator
    features[base + 2] = (features[base + 2] - wrist[2]) / denominator
  }
}
