import { describe, expect, it } from 'vitest'
import { preprocessFeatureVector, preprocessSequence } from '../src/vision/preprocessing'

describe('preprocessing', () => {
  it('sanitizes non-finite values in identity mode', () => {
    expect(preprocessFeatureVector([1, Number.NaN, Infinity])).toEqual([1, 0, 0])
  })

  it('preserves sequence shape', () => {
    const sequence = preprocessSequence(Array.from({ length: 30 }, () => new Array(126).fill(0)))
    expect(sequence).toHaveLength(30)
    expect(sequence[0]).toHaveLength(126)
  })
})
