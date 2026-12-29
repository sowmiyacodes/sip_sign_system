import { describe, expect, it } from 'vitest'
import { preprocessFeatureVector, preprocessSequence } from '../src/vision/preprocessing'

describe('preprocessing', () => {
  it('normalizes each hand relative to its wrist and palm scale', () => {
    const frame = new Array(126).fill(0)
    frame[0] = 2
    frame[1] = 3
    frame[2] = 4
    frame[27] = 2
    frame[28] = 5
    frame[29] = 4
    frame[3] = 4
    frame[4] = 3
    frame[5] = 4

    const normalized = preprocessFeatureVector(frame)
    expect(normalized.slice(0, 3)).toEqual([0, 0, 0])
    expect(normalized.slice(3, 6)).toEqual([1, 0, 0])
    expect(normalized.slice(27, 30)).toEqual([0, 1, 0])
    expect(normalized.slice(63)).toEqual(new Array(63).fill(0))
  })

  it('sanitizes invalid coordinates and preserves sequence shape', () => {
    const frame = new Array(126).fill(0)
    frame[0] = Number.NaN
    frame[1] = Infinity
    expect(preprocessFeatureVector(frame).slice(0, 3)).toEqual([0, 0, 0])

    const sequence = preprocessSequence(Array.from({ length: 30 }, () => new Array(126).fill(0)))
    expect(sequence).toHaveLength(30)
    expect(sequence[0]).toHaveLength(126)
  })

  it('rejects incomplete feature frames', () => {
    expect(() => preprocessFeatureVector([1, 2, 3])).toThrow('Expected 126 features')
  })
})
