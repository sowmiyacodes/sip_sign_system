import type { VideoSource } from '../types/video'

export abstract class AbstractVideoSource implements VideoSource {
  abstract start(): Promise<HTMLVideoElement>
  abstract stop(): void
  abstract getStream(): MediaStream | null
}
