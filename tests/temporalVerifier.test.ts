import { describe, expect, it } from 'vitest'
import { TemporalVerifier } from '../src/verification/temporalVerifier'

const prediction = (label: string, confidence = 0.9) => ({ label, confidence, probabilities: [confidence] })

describe('TemporalVerifier', () => {
  it('requires consecutive predictions', () => {
    const verifier = new TemporalVerifier({ confidenceThreshold: 0.75, consecutivePredictions: 3, cooldownMilliseconds: 1000 })
    expect(verifier.verify(prediction('Fire Emergency'), 100, true).type).toBe('pending')
    expect(verifier.verify(prediction('Fire Emergency'), 101, true).type).toBe('pending')
    expect(verifier.verify(prediction('Fire Emergency'), 102, true).type).toBe('confirmed')
  })

  it('treats low confidence as unknown', () => {
    const verifier = new TemporalVerifier({ confidenceThreshold: 0.75, consecutivePredictions: 1, cooldownMilliseconds: 1000 })
    expect(verifier.verify(prediction('Unknown / Uncertain', 0.4), 100, true).type).toBe('none')
  })

  it('supports cancellation', () => {
    const verifier = new TemporalVerifier({ confidenceThreshold: 0.75, consecutivePredictions: 3, cooldownMilliseconds: 1000 })
    verifier.verify(prediction('Fire Emergency'), 100, true)
    expect(verifier.cancel().type).toBe('cancelled')
  })

  it('does not verify when model is not loaded', () => {
    const verifier = new TemporalVerifier({ confidenceThreshold: 0.75, consecutivePredictions: 1, cooldownMilliseconds: 1000 })
    expect(verifier.verify(prediction('Fire Emergency'), 100, false).type).toBe('none')
  })
})
