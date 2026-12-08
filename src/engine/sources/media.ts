/**
 * Image / GIF / video files via Asciify's `loadStudioMedia`.
 * Asciify does the decoding (images, GIF frame timing, video seeking); this wrapper adapts it to FrameSource
 * and adds native playback for video (so preview doesn't pay a seek per frame).
 */

import { loadStudioMedia, type StudioMedia, type StudioSource } from '../asciify/asciify';
import { isVideoElement, type FrameSource, type SourceKind } from './types';

export interface MediaOrigin {
  /** What was loaded: a File (upload / drop) or a URL. Kept so `fork()` can load an independent copy. */
  input: File | string;
  name?: string;
}

function kindOf(media: StudioMedia, input: File | string): SourceKind {
  if (isVideoElement(media.source)) return 'video';
  const name = typeof input === 'string' ? input : input.name;
  const type = typeof input === 'string' ? '' : input.type;
  if (/gif/i.test(type) || /\.gif($|\?)/i.test(name)) return 'gif';
  return media.animated ? 'gif' : 'image';
}

export class MediaFrameSource implements FrameSource {
  readonly kind: SourceKind;
  readonly name: string;
  private destroyed = false;
  private video: HTMLVideoElement | null;

  private constructor(private readonly media: StudioMedia, private readonly origin: MediaOrigin) {
    this.kind = kindOf(media, origin.input);
    this.name = origin.name ?? (typeof origin.input === 'string' ? decodeURIComponent(origin.input.split('/').pop() ?? 'media') : origin.input.name);
    this.video = isVideoElement(media.source) ? media.source : null;
    if (this.video) {
      this.video.loop = true;
      this.video.muted = true;
      this.video.playsInline = true;
    }
  }

  static async load(input: File | string, name?: string, signal?: AbortSignal): Promise<MediaFrameSource> {
    const media = await loadStudioMedia(input, signal);
    return new MediaFrameSource(media, { input, name });
  }

  get width() { return this.media.width; }
  get height() { return this.media.height; }
  get duration() { return this.media.duration; }
  get animated() { return this.media.animated; }
  get live() { return false; }
  get selfPlaying() { return this.video !== null; }

  frame(time: number): StudioSource {
    return this.media.frame(time);
  }

  seek(time: number, signal?: AbortSignal): Promise<void> {
    return this.media.seek(time, signal);
  }

  play() {
    void this.video?.play().catch(() => undefined);
  }

  pause() {
    this.video?.pause();
  }

  currentTime(): number {
    return this.video ? this.video.currentTime : 0;
  }

  async fork(): Promise<FrameSource> {
    return MediaFrameSource.load(this.origin.input, this.origin.name);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.video?.pause();
    this.media.destroy();
  }
}
