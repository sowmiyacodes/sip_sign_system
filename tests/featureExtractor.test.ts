import { describe, expect, it } from 'vitest'
import { extractFeatureVector, FEATURE_FRAME_SIZE } from '../src/vision/featureExtractor'

describe('feature extractor', () => {
  it('creates a 126-value frame', () => {
    expect(extractFeatureVector({ Left: null, Right: null })).toHaveLength(FEATURE_FRAME_SIZE)
  })

  it('orders left hand before right hand', () => {
    const left = Array.from({ length: 21 }, (_, index) => ({ x: index + 1, y: 0, z: 0 }))
    const right = Array.from({ length: 21 }, (_, index) => ({ x: 100 + index, y: 0, z: 0 }))
    const frame = extractFeatureVector({ Left: left, Right: right })
    expect(frame.slice(0, 3)).toEqual([1, 0, 0])
    expect(frame.slice(63, 66)).toEqual([100, 0, 0])
  })

  it('uses zeros for a missing hand and sanitizes invalid coordinates', () => {
    const left = Array.from({ length: 21 }, () => ({ x: Number.NaN, y: 0, z: 0 }))
    const frame = extractFeatureVector({ Left: left, Right: null })
    expect(frame.slice(63)).toEqual(new Array(63).fill(0))
    expect(frame[0]).toBe(0)
  })
})
