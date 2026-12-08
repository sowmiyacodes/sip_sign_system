export interface ModelMetadata {
  inputName: string
  outputName: string
  inputShape: number[]
  outputShape: number[]
}

export type ModelLoadState = 'not-loaded' | 'loading' | 'loaded' | 'error'
