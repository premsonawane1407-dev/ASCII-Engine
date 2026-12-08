import { useRef, useState } from 'react';
import { createStudioCurveLookup, type StudioCurvePoint } from '../../engine';
import { store } from '../state/store';
import { useDoc } from '../state/hooks';
import { Icon } from '../ui/Icon';

const CHANNELS = ['rgb', 'red', 'green', 'blue'] as const;
type Channel = (typeof CHANNELS)[number];
const COLOR: Record<Channel, string> = { rgb: '#e6e3da', red: '#ff6b6b', green: '#7be08a', blue: '#6fa8ff' };
const IDENTITY: StudioCurvePoint[] = [[0, 0], [1, 1]];
const MAX_POINTS = 16;

/** Tone curve editor (per channel). Drag points; double-click the graph to add one, double-click a point to remove it. */
export function CurvesEditor() {
  const curves = useDoc((d) => d.settings.color.curves);
  const [ch, setCh] = useState<Channel>('rgb');
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const pts: StudioCurvePoint[] = (curves?.[ch] && curves[ch]!.length >= 2 ? curves[ch]! : IDENTITY) as StudioCurvePoint[];

  const write = (next: StudioCurvePoint[], key = `curve:${ch}`) => store.patchSettings({ color: { curves: { [ch]: next } } }, key);

  const toLocal = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height))];
  };

  const onMove = (e: React.PointerEvent) => {
    if (drag === null) return;
    const [x, y] = toLocal(e);
    const last = pts.length - 1;
    const lo = drag === 0 ? 0 : pts[drag - 1]![0] + 0.01;
    const hi = drag === last ? 1 : pts[drag + 1]![0] - 0.01;
    const nx = drag === 0 ? 0 : drag === last ? 1 : Math.min(hi, Math.max(lo, x));
    write(pts.map((p, i) => (i === drag ? ([nx, y] as StudioCurvePoint) : p)));
  };

  const lookup = createStudioCurveLookup(pts);
  const poly = Array.from({ length: 64 }, (_, i) => {
    const idx = Math.round((i / 63) * 255);
    return `${(idx / 255) * 100},${100 - (lookup[idx]! / 255) * 100}`;
  }).join(' ');

  return (
    <div className="curves">
      <div className="chips" role="tablist" aria-label="Curve channel">
        {CHANNELS.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={ch === c} className={`chip${ch === c ? ' on' : ''}`} style={ch === c ? { borderColor: COLOR[c], color: COLOR[c] } : undefined} onClick={() => setCh(c)}>
            {c.toUpperCase()}
          </button>
        ))}
        <span className="grow" />
        <button type="button" className="rbtn" title="Reset this curve" aria-label="Reset this curve" onClick={() => write(IDENTITY, '')} disabled={!curves?.[ch] || curves[ch]!.length < 2}>
          <Icon name="reset" size={11} />
        </button>
      </div>
      <svg
        ref={svg}
        viewBox="0 0 100 100"
        className="curve-svg"
        role="application"
        aria-label={`${ch} tone curve editor`}
        onPointerMove={onMove}
        onPointerUp={() => setDrag(null)}
        onPointerLeave={() => setDrag(null)}
        onDoubleClick={(e) => {
          if (pts.length >= MAX_POINTS) return;
          const [x] = toLocal(e);
          if (pts.some((p) => Math.abs(p[0] - x) < 0.03)) return;
          const idx = Math.round(x * 255);
          const y = lookup[idx]! / 255;
          write([...pts, [x, y] as StudioCurvePoint].sort((a, b) => a[0] - b[0]), '');
        }}
      >
        <g stroke="#2a2a30" strokeWidth={0.4}>
          {[25, 50, 75].map((v) => (
            <g key={v}>
              <line x1={v} y1={0} x2={v} y2={100} />
              <line x1={0} y1={v} x2={100} y2={v} />
            </g>
          ))}
        </g>
        <line x1={0} y1={100} x2={100} y2={0} stroke="#3a3a42" strokeWidth={0.5} strokeDasharray="2 2" />
        <polyline points={poly} fill="none" stroke={COLOR[ch]} strokeWidth={1.2} />
        {pts.map((p, i) => (
          <circle
            key={i}
            cx={p[0] * 100}
            cy={100 - p[1] * 100}
            r={drag === i ? 3.4 : 2.6}
            fill="#0b0b0c"
            stroke={COLOR[ch]}
            strokeWidth={1.2}
            style={{ cursor: 'grab' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.currentTarget as SVGCircleElement).ownerSVGElement?.setPointerCapture(e.pointerId);
              setDrag(i);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (i > 0 && i < pts.length - 1) write(pts.filter((_, j) => j !== i), '');
            }}
          />
        ))}
      </svg>
    </div>
  );
}
