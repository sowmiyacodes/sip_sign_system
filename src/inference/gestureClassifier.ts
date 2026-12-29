import * as tf from '@tensorflow/tfjs'
import { GESTURE_CLASSES } from '../config/gestureClasses'
import type { Prediction } from '../types/gesture'
import type { ModelMetadata } from './modelTypes'

export class GestureClassifier {
  private model: tf.LayersModel | null
  private metadata: ModelMetadata | null

  constructor(model: tf.LayersModel | null = null, metadata: ModelMetadata | null = null) {
    this.model = model
    this.metadata = metadata
  }

  setModel(model: tf.LayersModel, metadata: ModelMetadata): void {
    if (this.model && this.model !== model) this.model.dispose()
    this.model = model
    this.metadata = metadata
  }

  isLoaded(): boolean {
    return this.model !== null
  }

  async classify(sequence: number[][]): Promise<Prediction> {
    if (!this.model || !this.metadata) {
      throw new Error('Model not loaded — inference unavailable.')
    }

    if (sequence.length !== 30 || sequence.some((frame) => frame.length !== 126)) {
      throw new Error(`Invalid sequence shape: expected [1,30,126], received [1,${sequence.length},${sequence[0]?.length ?? 0}].`)
    }

    const inputShape = this.metadata.inputShape
    if (inputShape.length !== 3 || inputShape[1] !== 30 || inputShape[2] !== 126) {
      throw new Error(`Loaded model input shape ${JSON.stringify(inputShape)} is incompatible; expected [batch,30,126].`)
    }

    const outputShape = this.metadata.outputShape
    const classCount = GESTURE_CLASSES.length
    if (outputShape[1] !== classCount) {
      throw new Error(`Model output classes (${outputShape[1]}) do not match configured classes (${classCount}).`)
    }

    const input = tf.tensor3d([sequence], [1, sequence.length, sequence[0]?.length ?? 0])
    let rawOutput: tf.Tensor | null = null
    let probabilities: number[]
    try {
      rawOutput = this.model.predict(input) as tf.Tensor
      probabilities = Array.from(await rawOutput.data())
    } finally {
      input.dispose()
      rawOutput?.dispose()
    }

    if (probabilities.length !== classCount || probabilities.some((value) => !Number.isFinite(value))) {
      throw new Error('Model returned invalid class probabilities.')
    }

    let highestIndex = 0
    for (let index = 1; index < probabilities.length; index += 1) {
      if (probabilities[index] > probabilities[highestIndex]) highestIndex = index
    }

    return {
      label: GESTURE_CLASSES[highestIndex] ?? 'Unknown / Uncertain',
      confidence: probabilities[highestIndex],
      probabilities: Array.from(probabilities),
    }
  }
}
