/**
 * Source abstraction: anything the engine can turn into ASCII.
 *
 * Images, GIFs and video files are loaded by Asciify's `loadStudioMedia` (decoding, GIF frame timing, seeking);
 * ASCII Engine adds the live sources it does not ship as a packaged abstraction: webcam, existing
 * canvas / video elements, and Three.js scenes. All of them present the same minimal contract.
 */

import type { StudioSource } from '../asciify/asciify';

export type SourceKind = 'image' | 'gif' | 'video' | 'webcam' | 'canvas' | 'video-element' | 'three';

export interface FrameSource {
  readonly kind: SourceKind;
  readonly name: string;
  /** Intrinsic pixel size. */
  readonly width: number;
  readonly height: number;
  /** Seconds. 0 for stills and live sources. */
  readonly duration: number;
  /** Frame content depends on time (video, GIF, live). */
  readonly animated: boolean;
  /** Pixels change in place on their own (webcam, canvas, 3D): the engine re-samples every frame. */
  readonly live: boolean;
  /**
   * Plays on its own clock (a video, a `<video>` element): the engine follows `currentTime()` instead of driving it.
   * Live sources (webcam, canvas, 3D) are not self-playing: their pixels are live, but the timeline is the engine's.
   */
  readonly selfPlaying: boolean;
  /** The pixels for `time` (seconds). May return the same object each call; see `live`. */
  frame(time: number): StudioSource;
  seek(time: number, signal?: AbortSignal): Promise<void>;
  /** Called once per engine frame before `frame()`; live sources update their pixels here. */
  tick?(time: number, dt: number): void;
  play?(): void;
  pause?(): void;
  currentTime?(): number;
  /** An independent copy for deterministic export (a shared <video> would disturb the preview). */
  fork?(): Promise<FrameSource>;
  /** Release every resource: object URLs, tracks, GL contexts. Safe to call twice. */
  destroy(): void;
}

export function isVideoElement(s: unknown): s is HTMLVideoElement {
  return typeof HTMLVideoElement !== 'undefined' && s instanceof HTMLVideoElement;
}
