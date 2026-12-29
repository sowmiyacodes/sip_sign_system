import * as tf from '@tensorflow/tfjs'
import type { ModelMetadata } from './modelTypes'
import { GESTURE_CLASSES } from '../config/gestureClasses'

export class BrowserModelLoader {
  async loadLayersModel(url: string): Promise<{ model: tf.LayersModel; metadata: ModelMetadata }> {
    const model = await tf.loadLayersModel(url)
    const inputShape = model.inputs[0]?.shape
    const outputShape = model.outputs[0]?.shape
    if (
      !inputShape
      || inputShape.length !== 3
      || inputShape[1] !== 30
      || inputShape[2] !== 126
      || !outputShape
      || outputShape.length !== 2
      || outputShape[1] !== GESTURE_CLASSES.length
    ) {
      model.dispose()
      throw new Error('Model shape is incompatible; expected input [batch,30,126] and output [batch,8].')
    }

    const metadata: ModelMetadata = {
      inputName: model.inputs[0].name,
      outputName: model.outputs[0].name,
      inputShape: inputShape.map((value) => value ?? -1),
      outputShape: outputShape.map((value) => value ?? -1),
    }

    return { model, metadata }
  }
}
