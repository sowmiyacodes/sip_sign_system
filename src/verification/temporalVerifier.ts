import type { EmergencyEvent, Prediction } from '../types/gesture'

export interface VerifierConfig {
  confidenceThreshold: number
  consecutivePredictions: number
  cooldownMilliseconds: number
}

export class TemporalVerifier {
  private config: VerifierConfig
  private consecutive = 0
  private pendingGesture: string | null = null
  private lastEventAt: number | null = null

  constructor(config: VerifierConfig) {
    this.config = config
    this.validateConfig(config)
  }

  updateConfig(config: VerifierConfig): void {
    this.validateConfig(config)
    this.config = config
  }

  private validateConfig(config: VerifierConfig): void {
    if (!Number.isFinite(config.confidenceThreshold) || config.confidenceThreshold < 0 || config.confidenceThreshold > 1) {
      throw new Error('Confidence threshold must be between 0 and 1.')
    }
    if (!Number.isInteger(config.consecutivePredictions) || config.consecutivePredictions < 1) {
      throw new Error('Consecutive prediction requirement must be at least 1.')
    }
  }

  verify(prediction: Prediction, now = Date.now(), modelLoaded = true): EmergencyEvent {
    if (!modelLoaded) {
      this.resetPending()
      return { type: 'none' }
    }

    if (this.lastEventAt !== null && now - this.lastEventAt < this.config.cooldownMilliseconds) {
      return { type: 'none' }
    }

    if (prediction.confidence < this.config.confidenceThreshold || prediction.label === 'Unknown / Uncertain') {
      this.resetPending()
      return { type: 'none' }
    }

    if (prediction.label === 'Normal Activity' || prediction.label === 'Cancel') {
      this.resetPending()
      return { type: 'none' }
    }

    if (this.pendingGesture === prediction.label) {
      this.consecutive += 1
    } else {
      this.pendingGesture = prediction.label
      this.consecutive = 1
    }

    if (this.consecutive >= this.config.consecutivePredictions) {
      this.lastEventAt = now
      this.consecutive = 0
      this.pendingGesture = null
      return { type: 'confirmed', gesture: prediction.label, timestamp: new Date(now) }
    }

    return { type: 'pending', gesture: prediction.label, timestamp: new Date(now) }
  }

  cancel(): EmergencyEvent {
    this.resetPending()
    return { type: 'cancelled', timestamp: new Date() }
  }

  private resetPending(): void {
    this.consecutive = 0
    this.pendingGesture = null
  }
}
