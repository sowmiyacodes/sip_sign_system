export function validatePositiveInteger(value: number, name: string, minimum: number, maximum: number): number {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}.`)
  }
  return value
}

export function validateProbability(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1
}
