import { useEffect, useRef, useState } from 'react';
import type { EffectDefinition } from '../../engine';
import { EffectPreviewer } from '../state/previews';
import { useUi } from '../state/hooks';

/**
 * A thumbnail of an effect rendered for real on the preview picture: its representative still frame, animated while `hot`
 * (hovered or focused) unless the user turned hover previews off in Settings. Attach `ref` to a 256×192 canvas. `mode` is
 * for the Transition effects ("out" shows the picture disappearing). `version` changes when the preview picture does.
 */
export function useThumb(def: EffectDefinition, version: number, wanted: boolean, mode?: 'in' | 'out') {
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'pending' | 'ready' | 'failed'>('pending');
  const animate = useUi((u) => u.hoverPreviews);
  const hot = wanted && animate;

  useEffect(() => {
    let alive = true;
    const prev = EffectPreviewer.get();
    setState('pending');
    void prev.still(def.id, mode).then((still) => {
      if (!alive) return;
      const c = ref.current;
      if (!still || !c) return setState('failed');
      c.width = still.width;
      c.height = still.height;
      c.getContext('2d')!.drawImage(still, 0, 0);
      setState('ready');
    });
    return () => {
      alive = false;
    };
  }, [def.id, version, mode]);

  useEffect(() => {
    if (!hot || state !== 'ready') return;
    let alive = true;
    const prev = EffectPreviewer.get();
    const t0 = performance.now();
    const loop = async () => {
      while (alive) {
        const c = ref.current;
        if (!c) return;
        await prev.render(def.id, (performance.now() - t0) / 1000 + (def.previewTime ?? 0.2), c, 0, mode);
        await new Promise((r) => setTimeout(r, 40));
      }
    };
    void loop();
    return () => {
      alive = false;
      const still = ref.current;
      void prev.still(def.id, mode).then((s) => s && still && still.getContext('2d')!.drawImage(s, 0, 0));
    };
  }, [hot, state, def.id, def.previewTime, mode]);

  return { ref, state };
}
