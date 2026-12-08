import { describe, expect, it } from 'vitest'
import { SequenceBuffer } from '../src/vision/sequenceBuffer'

describe('SequenceBuffer', () => {
  it('does not return a sequence before 30 frames', () => {
    const buffer = new SequenceBuffer(30)
    for (let index = 0; index < 29; index += 1) expect(buffer.add(new Array(126).fill(index))).toBeNull()
    expect(buffer.getStatus()).toBe('collecting')
  })

  it('returns a rolling 30-frame sequence', () => {
    const buffer = new SequenceBuffer(30)
    for (let index = 0; index < 30; index += 1) buffer.add(new Array(126).fill(index))
    const sequence = buffer.add(new Array(126).fill(30))
    expect(sequence).toHaveLength(30)
    expect(sequence?.[0][0]).toBe(1)
    expect(sequence?.[29][0]).toBe(30)
  })

  it('resets cleanly', () => {
    const buffer = new SequenceBuffer(30)
    buffer.add(new Array(126).fill(1))
    buffer.reset()
    expect(buffer.getLength()).toBe(0)
    expect(buffer.getStatus()).toBe('waiting')
  })
})
