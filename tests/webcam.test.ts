import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraError, WebcamFrameSource, type CameraErrorCode } from '../src/engine/sources/live';

/** A stand-in camera: a stream with one track whose readyState flips when it is stopped (`end()` is the camera being unplugged). */
function makeCamera(opts: { playFails?: boolean; label?: string } = {}) {
  const listeners: Record<string, (() => void)[]> = {};
  const track = {
    label: opts.label ?? '',
    readyState: 'live' as 'live' | 'ended',
    stop: vi.fn(() => {
      track.readyState = 'ended';
    }),
    getSettings: () => ({ deviceId: 'cam-1' }),
    addEventListener: (type: string, fn: () => void) => {
      (listeners[type] ??= []).push(fn);
    },
    end: () => {
      track.readyState = 'ended';
      for (const fn of listeners.ended ?? []) fn();
    },
  };
  const stream = { getTracks: () => [track] };
  const video = {
    playsInline: false,
    muted: false,
    srcObject: null as unknown,
    videoWidth: 640,
    videoHeight: 480,
    currentTime: 0,
    play: vi.fn(async () => {
      if (opts.playFails) throw new Error('autoplay blocked');
    }),
    pause: vi.fn(),
    addEventListener: vi.fn(),
  };
  const canvas = { width: 0, height: 0, getContext: () => ({ save() {}, scale() {}, drawImage() {}, restore() {} }) };
  const getUserMedia = vi.fn(async () => stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('document', { createElement: (tag: string) => (tag === 'video' ? video : canvas) });
  return { track, stream, video, getUserMedia };
}

describe('webcam source', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it('never touches the camera until start() is called', () => {
    const { getUserMedia } = makeCamera();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('asks for exactly one video-only stream when started', async () => {
    const { getUserMedia } = makeCamera();
    const cam = await WebcamFrameSource.start();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    const args = (getUserMedia.mock.calls[0] as unknown as [MediaStreamConstraints])[0];
    expect(args.audio).toBe(false);
    expect(cam.active).toBe(true);
    expect(cam.live).toBe(true);
    cam.destroy();
  });

  it('stops every camera track and detaches the video when destroyed', async () => {
    const { track, video } = makeCamera();
    const cam = await WebcamFrameSource.start();
    expect(track.readyState).toBe('live');
    cam.destroy();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(track.readyState).toBe('ended');
    expect(video.pause).toHaveBeenCalled();
    expect(video.srcObject).toBeNull();
    expect(cam.active).toBe(false);
  });

  it('destroy is idempotent', async () => {
    const { track } = makeCamera();
    const cam = await WebcamFrameSource.start();
    cam.destroy();
    cam.destroy();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('releases the camera if the stream cannot be played', async () => {
    const { track } = makeCamera({ playFails: true });
    await expect(WebcamFrameSource.start()).rejects.toThrow(/Could not start the camera stream/);
    expect(track.stop).toHaveBeenCalled();
    expect(track.readyState).toBe('ended');
  });

  it('turns permission errors into readable messages', async () => {
    makeCamera();
    for (const [name, text] of [
      ['NotAllowedError', /permission was denied/],
      ['NotFoundError', /No camera was found/],
    ] as const) {
      const err = Object.assign(new Error('x'), { name });
      vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => Promise.reject(err)) } });
      await expect(WebcamFrameSource.start()).rejects.toThrow(text);
    }
  });

  it('explains when the browser has no camera API', async () => {
    vi.stubGlobal('navigator', {});
    await expect(WebcamFrameSource.start()).rejects.toThrow(/does not support camera access/);
  });

  it('says so when the page is not allowed to use the camera at all (a plain http:// address)', async () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('window', { isSecureContext: false });
    await expect(WebcamFrameSource.start()).rejects.toMatchObject({ code: 'insecure', message: expect.stringMatching(/secure page/) });
    vi.stubGlobal('window', { isSecureContext: true });
    await expect(WebcamFrameSource.start()).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('runs on the engine’s timeline, not on the camera’s own clock', async () => {
    // A camera's media time only counts up. Following it ran the playhead past the end of the timeline, so an outro hid the
    // picture for good and looping keyframes never looped.
    makeCamera();
    const cam = await WebcamFrameSource.start();
    expect(cam.selfPlaying).toBe(false);
    expect(cam.live).toBe(true);
    expect(cam.duration).toBe(0);
    cam.destroy();
  });

  it('is named after the camera the browser reports, and knows its device id', async () => {
    makeCamera({ label: 'Integrated Camera' });
    const named = await WebcamFrameSource.start();
    expect(named.name).toBe('Integrated Camera');
    expect(named.deviceId).toBe('cam-1');
    named.destroy();
    makeCamera();
    const anonymous = await WebcamFrameSource.start();
    expect(anonymous.name).toBe('Webcam');
    anonymous.destroy();
  });

  it('tells apart why the camera could not be started', async () => {
    makeCamera();
    const cases: [string, CameraErrorCode, RegExp][] = [
      ['NotAllowedError', 'denied', /permission was denied/],
      ['SecurityError', 'denied', /permission was denied/],
      ['NotFoundError', 'not-found', /No camera was found/],
      ['NotReadableError', 'busy', /another app/],
      ['AbortError', 'busy', /another app/],
      ['SomethingElse', 'failed', /Could not start the camera: boom/],
    ];
    for (const [name, code, text] of cases) {
      const err = Object.assign(new Error('boom'), { name });
      vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => Promise.reject(err)) } });
      const caught = await WebcamFrameSource.start().catch((e: unknown) => e);
      expect(caught, name).toBeInstanceOf(CameraError);
      expect((caught as CameraError).code, name).toBe(code);
      expect((caught as CameraError).message, name).toMatch(text);
    }
  });

  it('retries once with a plain request when the driver refuses the preferred size or facing mode', async () => {
    const { getUserMedia } = makeCamera();
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'OverconstrainedError' }));
    const cam = await WebcamFrameSource.start();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect((getUserMedia.mock.calls[1] as unknown as [MediaStreamConstraints])[0]).toEqual({ audio: false, video: true });
    cam.destroy();
  });

  it('keeps the chosen camera when it retries, and gives up after the second refusal', async () => {
    const { getUserMedia } = makeCamera();
    const busy = Object.assign(new Error('x'), { name: 'NotReadableError' });
    getUserMedia.mockRejectedValue(busy);
    await expect(WebcamFrameSource.start({ deviceId: 'cam-2' })).rejects.toMatchObject({ code: 'busy' });
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect((getUserMedia.mock.calls[1] as unknown as [MediaStreamConstraints])[0]).toEqual({ audio: false, video: { deviceId: { exact: 'cam-2' } } });
  });

  it('never asks twice after a refusal by the user', async () => {
    const { getUserMedia } = makeCamera();
    getUserMedia.mockRejectedValue(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    await expect(WebcamFrameSource.start()).rejects.toMatchObject({ code: 'denied' });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('gives up, and releases the camera, when it never delivers a picture', async () => {
    vi.useFakeTimers();
    try {
      const { track, video } = makeCamera();
      video.videoWidth = 0; // playing, but no picture yet; the metadata event never comes
      const started = WebcamFrameSource.start();
      const outcome = expect(started).rejects.toThrow(/did not deliver a picture/);
      await vi.advanceTimersByTimeAsync(10_500);
      await outcome;
      expect(track.stop).toHaveBeenCalled();
      expect(track.readyState).toBe('ended');
    } finally {
      vi.useRealTimers();
    }
  });

  it('lists the cameras only, and names the ones the browser has not named yet', async () => {
    const list = async () => [
      { kind: 'audioinput', deviceId: 'mic', label: 'Microphone' },
      { kind: 'videoinput', deviceId: 'a', label: 'HD Camera' },
      { kind: 'videoinput', deviceId: 'b', label: '' },
    ];
    vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: list } });
    expect(await WebcamFrameSource.devices()).toEqual([
      { id: 'a', label: 'HD Camera' },
      { id: 'b', label: 'Camera 2' },
    ]);
    vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: async () => Promise.reject(new Error('no')) } });
    expect(await WebcamFrameSource.devices()).toEqual([]);
    vi.stubGlobal('navigator', {});
    expect(await WebcamFrameSource.devices()).toEqual([]);
  });

  it('tells the app when the camera stops by itself, once, but not when it was stopped on purpose', async () => {
    const first = makeCamera();
    const ended = vi.fn();
    const cam = await WebcamFrameSource.start({ onEnded: ended });
    first.track.end(); // unplugged, or taken by another app
    first.track.end();
    expect(ended).toHaveBeenCalledTimes(1);
    cam.destroy();

    const second = makeCamera();
    ended.mockClear();
    const cam2 = await WebcamFrameSource.start({ onEnded: ended });
    cam2.destroy(); // stopping the tracks ourselves is not a failure
    second.track.end();
    expect(ended).not.toHaveBeenCalled();
  });
});
