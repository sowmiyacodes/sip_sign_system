// Replace this list only with the exact output order from the trained model.
export const GESTURE_CLASSES = [
  'Normal Activity',
  'SOS / General SOS',
  'Fire Emergency',
  'Medical Emergency',
  'Assault',
  'Crash',
  'Choking',
  'Cancel',
] as const

export type GestureClass = (typeof GESTURE_CLASSES)[number]
