import type { AbstractVideoSource } from './videoSource'

export interface CameraConstraintsConfig {
  width: number
  height: number
  facingMode: 'user' | 'environment'
}

export class WebcamSource implements AbstractVideoSource {
  private stream: MediaStream | null = null
  private video: HTMLVideoElement
  private config: CameraConstraintsConfig

  constructor(video: HTMLVideoElement, config: CameraConstraintsConfig) {
    this.video = video
    this.config = config
  }

  async start(): Promise<HTMLVideoElement> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera access is not supported by this browser.')
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: this.config.width },
        height: { ideal: this.config.height },
        facingMode: { ideal: this.config.facingMode },
      },
      audio: false,
    })

    this.video.srcObject = this.stream
    await this.video.play()
    return this.video
  }

  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.video.pause()
    this.video.srcObject = null
  }

  getStream(): MediaStream | null {
    return this.stream
  }
}
