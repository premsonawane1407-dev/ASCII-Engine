import { useRef } from 'react';
import { THREE_SHAPES } from '../../engine';
import { store } from '../state/store';
import { useUi } from '../state/hooks';
import { Section } from '../ui/controls';
import { Icon, type IconName } from '../ui/Icon';

const PICKERS: { id: string; label: string; icon: IconName; accept: string }[] = [
  { id: 'image', label: 'Image', icon: 'image', accept: '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml' },
  { id: 'video', label: 'Video', icon: 'video', accept: '.mp4,.webm,.mov,.m4v,video/*' },
  { id: 'gif', label: 'GIF', icon: 'gif', accept: '.gif,image/gif' },
];

export function MediaPanel() {
  const label = useUi((u) => u.sourceLabel);
  const kind = useUi((u) => u.sourceKind);
  const loading = useUi((u) => u.loading);
  const webcam = useUi((u) => u.webcam);
  const camera = useUi((u) => u.camera);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  return (
    <>
      <Section title="Source" open>
        <div className="current" title={label}>
          <span className="dim">Current</span>
          <span className="current-name">{loading ? 'Loading…' : label || 'none'}</span>
        </div>
        <div className="grid3">
          {PICKERS.map((p) => (
            <div key={p.id}>
              <input
                ref={(el) => {
                  inputs.current[p.id] = el;
                }}
                type="file"
                hidden
                accept={p.accept}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void store.loadFile(f);
                }}
              />
              <button type="button" className="tile" onClick={() => inputs.current[p.id]?.click()} disabled={loading}>
                <Icon name={p.icon} size={18} />
                <span>{p.label}</span>
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className={`btn wide${webcam ? ' on' : ''}`}
          disabled={loading}
          onClick={() => void (webcam ? store.stopWebcam() : camera.asking ? store.cancelWebcam() : store.startWebcam())}
        >
          <Icon name="camera" size={14} /> {webcam ? 'Stop webcam' : camera.asking ? 'Waiting for the camera… (cancel)' : 'Start webcam'}
        </button>
        {webcam && camera.devices.length > 1 && (
          <label className="camera-pick">
            <span className="dim">Camera</span>
            <select className="select" aria-label="Camera" value={camera.deviceId} disabled={camera.asking} onChange={(e) => void store.startWebcam(e.target.value)}>
              {camera.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {camera.asking && !webcam && <p className="hint">Your browser should be asking to use the camera: look near the address bar and choose Allow. Nothing is recorded or uploaded.</p>}
        {camera.error && (
          <p className="hint warn" role="alert">
            <b>{camera.error.message}</b> {camera.error.hint}
          </p>
        )}
        <p className="hint">The camera is only requested when you press Start. Drag and drop files onto the preview works too.</p>
        <button type="button" className="btn wide ghost" disabled={loading} onClick={() => void store.loadDemo()}>
          Load the demo portrait
        </button>
      </Section>

      <Section title="3D source" open>
        <div className="grid3">
          {THREE_SHAPES.map((s) => (
            <button key={s.id} type="button" className={`tile small${kind === 'three' && label.includes(s.label) ? ' on' : ''}`} disabled={loading} onClick={() => void store.loadThree(s.id)}>
              <Icon name="cube" size={15} />
              <span>{s.label}</span>
            </button>
          ))}
        </div>
        <p className="hint">A lit, rotating Three.js object is rendered every frame and converted to ASCII. Three.js loads only when you pick one.</p>
      </Section>
    </>
  );
}
