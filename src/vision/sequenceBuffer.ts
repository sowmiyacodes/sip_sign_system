export type SequenceStatus = 'waiting' | 'collecting' | 'ready'

export class SequenceBuffer {
  private frames: number[][] = []
  private readonly sequenceLength: number

  constructor(sequenceLength = 30) {
    this.sequenceLength = sequenceLength
    if (!Number.isInteger(sequenceLength) || sequenceLength < 2) {
      throw new Error('Sequence length must be an integer of at least 2.')
    }
  }

  add(frame: number[]): number[][] | null {
    this.frames.push(frame)
    if (this.frames.length > this.sequenceLength) {
      this.frames.shift()
    }
    if (this.frames.length === this.sequenceLength) {
      return this.frames.map((item) => item)
    }
    return null
  }

  getStatus(): SequenceStatus {
    if (this.frames.length === 0) return 'waiting'
    if (this.frames.length < this.sequenceLength) return 'collecting'
    return 'ready'
  }

  getLength(): number {
    return this.frames.length
  }

  reset(): void {
    this.frames = []
  }
}
