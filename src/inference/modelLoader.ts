import * as tf from '@tensorflow/tfjs'
import type { ModelMetadata } from './modelTypes'

export class BrowserModelLoader {
  async loadLayersModel(url: string): Promise<{ model: tf.LayersModel; metadata: ModelMetadata }> {
    const model = await tf.loadLayersModel(url)
    const inputShape = model.inputs[0]?.shape
    const outputShape = model.outputs[0]?.shape
    if (!inputShape || !outputShape) {
      model.dispose()
      throw new Error('The loaded model does not expose valid input and output shapes.')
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
