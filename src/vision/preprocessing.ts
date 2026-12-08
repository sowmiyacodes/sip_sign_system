export interface PreprocessingConfig {
  mode: 'identity'
}

export const DEFAULT_PREPROCESSING: PreprocessingConfig = { mode: 'identity' }

export function preprocessFeatureVector(featureVector: number[], config: PreprocessingConfig = DEFAULT_PREPROCESSING): number[] {
  if (config.mode !== 'identity') return featureVector.map((value) => (Number.isFinite(value) ? value : 0))
  if (featureVector.some((value) => !Number.isFinite(value))) {
    return featureVector.map((value) => (Number.isFinite(value) ? value : 0))
  }
  return featureVector
}

export function preprocessSequence(sequence: number[][], config: PreprocessingConfig = DEFAULT_PREPROCESSING): number[][] {
  return sequence.map((frame) => preprocessFeatureVector(frame, config))
}
