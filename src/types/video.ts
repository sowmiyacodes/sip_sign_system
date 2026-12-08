export interface VideoSourceStatus {
  state: 'idle' | 'starting' | 'active' | 'stopping' | 'error'
  message: string
}

export interface VideoSource {
  start(): Promise<HTMLVideoElement>
  stop(): void
  getStream(): MediaStream | null
}
