/**
 * Live sources: webcam and existing page elements (canvas, <video>, <img>).
 * Original ASCII Engine code.
 */

import type { StudioSource } from '../asciify/asciify';
import { isVideoElement, type FrameSource } from './types';

// --------------------------------------------------------------------------------------------
// Webcam — permission is requested only when `start()` is called, and every track is stopped on destroy().
// --------------------------------------------------------------------------------------------

export interface WebcamOptions {
  /** Flip horizontally so it behaves like a mirror (default true). */
  mirror?: boolean;
  deviceId?: string;
  /** Ideal capture width (default 1280). */
  width?: number;
  /** Called once when the camera stops by itself (unplugged, taken by another app, permission withdrawn). Not called by `destroy()`. */
  onEnded?: () => void;
}

export type CameraErrorCode =
  /** The page may not use the camera at all: a plain `http://` address, or a frame that does not allow it. */
  | 'insecure'
  | 'unsupported'
  /** The user (or the host app / a saved choice) said no. */
  | 'denied'
  | 'not-found'
  /** Another app or tab holds the camera, or the driver refused to open it. */
  | 'busy'
  | 'failed';

/** Why the camera could not be started. `message` reads well on its own; `code` lets an app add instructions for fixing it. */
export class CameraError extends Error {
  constructor(readonly code: CameraErrorCode, message: string) {
    super(message);
    this.name = 'CameraError';
  }
}

export interface CameraDevice {
  id: string;
  label: string;
}

/** How long a camera may take to deliver its first picture before the start is given up. */
const CAMERA_START_TIMEOUT_MS = 10_000;

function explainCameraError(e: unknown): CameraError {
  const err = e as DOMException | undefined;
  switch (err?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return new CameraError('denied', 'Camera permission was denied.');
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return new CameraError('not-found', 'No camera was found.');
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return new CameraError('busy', 'The camera could not be opened — another app or browser tab may be using it.');
    default:
      return new CameraError('failed', `Could not start the camera: ${err?.message ?? String(e)}`);
  }
}

/** Errors worth one more try with a plain request: some drivers refuse the preferred size or facing mode. */
const RETRY_PLAIN = new Set(['OverconstrainedError', 'ConstraintNotSatisfiedError', 'NotReadableError', 'TrackStartError', 'AbortError']);

export class WebcamFrameSource implements FrameSource {
  readonly kind = 'webcam' as const;
  readonly duration = 0;
  readonly animated = true;
  readonly live = true;
  /**
   * False on purpose. A camera's own media time only counts up, so following it would run the playhead past the end of the
   * timeline: an outro would hide the picture for good and looping keyframes would never loop. The camera runs on the
   * engine's timeline like a picture does; only the pixels are live.
   */
  readonly selfPlaying = false;
  private destroyed = false;
  private endedSent = false;
  private readonly flip: HTMLCanvasElement | null;
  private readonly flipCtx: CanvasRenderingContext2D | null;

  private constructor(private readonly stream: MediaStream, private readonly video: HTMLVideoElement, mirror: boolean, private readonly onEnded?: () => void) {
    this.flip = mirror ? document.createElement('canvas') : null;
    this.flipCtx = this.flip ? this.flip.getContext('2d') : null;
    if (this.flip) {
      this.flip.width = video.videoWidth || 1280;
      this.flip.height = video.videoHeight || 720;
    }
    if (onEnded) {
      for (const t of stream.getTracks()) t.addEventListener?.('ended', () => this.trackEnded());
    }
  }

  /** The camera's own name once the browser has shown it (empty before the user allowed the camera). */
  get label(): string {
    return this.stream.getTracks()[0]?.label ?? '';
  }

  get name(): string {
    return this.label || 'Webcam';
  }

  /** Id of the camera in use (for `WebcamOptions.deviceId`), or '' when the browser does not say. */
  get deviceId(): string {
    return this.stream.getTracks()[0]?.getSettings?.().deviceId ?? '';
  }

  /** The cameras the browser knows about. Their names appear only after the camera has been allowed once. */
  static async devices(): Promise<CameraDevice[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      return all.filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
    } catch {
      return [];
    }
  }

  static async start(opts: WebcamOptions = {}): Promise<WebcamFrameSource> {
    const devices = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    if (!devices?.getUserMedia) {
      if (typeof window !== 'undefined' && window.isSecureContext === false) throw new CameraError('insecure', 'Camera access needs a secure page (https:// or localhost).');
      throw new CameraError('unsupported', 'This browser does not support camera access (getUserMedia).');
    }
    const exact = opts.deviceId ? { deviceId: { exact: opts.deviceId } } : {};
    let stream: MediaStream;
    try {
      stream = await devices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: opts.width ?? 1280 }, ...exact } });
    } catch (first) {
      if (!RETRY_PLAIN.has((first as DOMException)?.name)) throw explainCameraError(first);
      try {
        stream = await devices.getUserMedia({ audio: false, video: opts.deviceId ? exact : true });
      } catch (second) {
        throw explainCameraError(second);
      }
    }
    const video = document.createElement('video');
    video.playsInline = true;
    video.muted = true;
    video.srcObject = stream;
    let timer = 0;
    try {
      await Promise.race([
        (async () => {
          await video.play();
          if (!video.videoWidth) await new Promise<void>((res) => video.addEventListener('loadedmetadata', () => res(), { once: true }));
        })(),
        new Promise<never>((_, rej) => {
          timer = setTimeout(() => rej(new Error('the camera did not deliver a picture')), CAMERA_START_TIMEOUT_MS) as unknown as number;
        }),
      ]);
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      throw new CameraError('failed', `Could not start the camera stream: ${(e as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
    return new WebcamFrameSource(stream, video, opts.mirror ?? true, opts.onEnded);
  }

  private trackEnded(): void {
    if (this.destroyed || this.endedSent || this.stream.getTracks().some((t) => t.readyState === 'live')) return;
    this.endedSent = true;
    this.onEnded?.();
  }

  get width() { return this.video.videoWidth || 1280; }
  get height() { return this.video.videoHeight || 720; }

  tick(): void {
    const f = this.flip, ctx = this.flipCtx;
    if (!f || !ctx || !this.video.videoWidth) return;
    if (f.width !== this.video.videoWidth || f.height !== this.video.videoHeight) {
      f.width = this.video.videoWidth;
      f.height = this.video.videoHeight;
    }
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(this.video, -f.width, 0, f.width, f.height);
    ctx.restore();
  }

  frame(): StudioSource {
    return this.flip ?? this.video;
  }

  async seek(): Promise<void> {
    /* live: nothing to seek */
  }

  currentTime(): number {
    return this.video.currentTime;
  }

  /** True while the camera tracks are live (used by the lifecycle tests). */
  get active(): boolean {
    return !this.destroyed && this.stream.getTracks().some((t) => t.readyState === 'live');
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stream.getTracks().forEach((t) => t.stop());
    this.video.pause();
    this.video.srcObject = null;
  }
}

// --------------------------------------------------------------------------------------------
// Existing page elements — the engine reads them but never owns or modifies them.
// --------------------------------------------------------------------------------------------

export type ElementSourceInput = HTMLCanvasElement | HTMLVideoElement | HTMLImageElement;

export class ElementFrameSource implements FrameSource {
  readonly kind;
  readonly name: string;
  readonly duration = 0;
  readonly live: boolean;
  readonly animated: boolean;
  readonly selfPlaying: boolean;

  constructor(private readonly el: ElementSourceInput, name?: string) {
    const isCanvas = typeof HTMLCanvasElement !== 'undefined' && el instanceof HTMLCanvasElement;
    const isVideo = isVideoElement(el);
    this.kind = isVideo ? ('video-element' as const) : ('canvas' as const);
    this.name = name ?? (isVideo ? 'Video element' : isCanvas ? 'Canvas element' : 'Image element');
    this.live = isCanvas || isVideo;
    this.animated = this.live;
    this.selfPlaying = isVideo;
  }

  get width() {
    const e = this.el;
    return isVideoElement(e) ? e.videoWidth || e.clientWidth : e instanceof HTMLImageElement ? e.naturalWidth : e.width;
  }
  get height() {
    const e = this.el;
    return isVideoElement(e) ? e.videoHeight || e.clientHeight : e instanceof HTMLImageElement ? e.naturalHeight : e.height;
  }

  frame(): StudioSource {
    return this.el;
  }
  async seek(): Promise<void> {
    /* external clock */
  }
  currentTime(): number {
    return isVideoElement(this.el) ? this.el.currentTime : 0;
  }
  destroy(): void {
    /* not ours to release */
  }
}
