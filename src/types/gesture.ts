export interface Prediction {
  label: string
  confidence: number
  probabilities: number[]
}

export type EventType = 'none' | 'pending' | 'confirmed' | 'cancelled'

export interface EmergencyEvent {
  type: EventType
  gesture?: string
  timestamp?: Date
}
