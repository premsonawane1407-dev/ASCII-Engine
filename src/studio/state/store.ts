/**
 * Studio project store — the single source of truth for the document the user edits, plus UI state.
 *
 * Rendering never goes through React: the store pushes the document into the engine (`engine.setSettings`,
 * `setEffects`, `setTimeline`) and the engine renders on its own loop. React only re-renders the panels whose
 * slice of the document changed. History is a stack of immutable `Doc` snapshots; continuous edits (slider drags)
 * are coalesced into one undo step per control.
 */

import {
  AsciiEngine,
  CameraError,
  DEFAULT_STUDIO_SETTINGS,
  BUILTIN_PRESETS,
  ThreeSceneSource,
  WebcamFrameSource,
  coerceParam,
  createEntry,
  createTransition,
  dropEntryTracks,
  duplicateEntry,
  findParam,
  findTrack,
  getEffect,
  getPath,
  keyIndexAt,
  loadUserPresets,
  mergeDeep,
  moveEntry,
  normalizeEntries,
  normalizePreset,
  normalizeDetail,
  normalizeStudioSettings,
  normalizeTimeline,
  normalizeTransition,
  parsePreset,
  patchOf,
  pauseEntry,
  presetFromState,
  registerBuiltinEffects,
  removeEntry,
  removeKey,
  resetParams,
  resolvePreset,
  restartEntry,
  resumeEntry,
  saveUserPresets,
  serializePreset,
  setClock,
  setDuration as setTimelineDuration,
  setEnabled,
  setIntensity,
  setLoop as setTimelineLoop,
  setParam,
  splitCell,
  upsertKey,
  downloadBlob,
  type EffectClock,
  type EffectEntry,
  type CameraDevice,
  type EffectCategory,
  type FrameSource,
  type KeyValue,
  type PlaybackState,
  type Preset,
  type StudioInput,
  type StudioSettings,
  type ThreeShape,
  transitionLength,
  type ParamValue,
  type Timeline,
  type TrackTarget,
  type TransitionKind,
  type TransitionSpec,
} from '../../engine';
import { DEMO_NAME, DEMO_URL } from './demo';
import { clearProjectJson, loadMedia, loadProjectJson, saveMedia, saveProjectJson } from './persist';
import { EffectPreviewer, type PreviewSource } from './previews';

registerBuiltinEffects();

// ------------------------------------------------------------------------------------------------
// Types
// ------------------------------------------------------------------------------------------------

export interface Doc {
  name: string;
  settings: StudioSettings;
  effects: EffectEntry[];
  timeline: Timeline;
  presetId: string | null;
  /** Internal resolution multiplier for cell sizes below Asciify's 3 px minimum (1 = none). The user-facing cell size is `settings.cellSize / detail`. */
  detail: number;
  /** How the picture appears at the start of the timeline / disappears at its end (null = it is simply there). */
  intro: TransitionSpec | null;
  outro: TransitionSpec | null;
}

export type Selection = { kind: 'source' } | { kind: 'effect'; id: string } | { kind: 'intro' } | { kind: 'outro' };
export type LeftTab = 'media' | 'presets' | 'effects';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export const QUALITY_PRESETS: Record<Quality, { label: string; size: number; cells: number; dpr: number; note: string }> = {
  low: { label: 'Low', size: 640, cells: 16_384, dpr: 1, note: 'Older laptops and phones' },
  medium: { label: 'Medium', size: 900, cells: 32_768, dpr: 1, note: 'Integrated graphics' },
  high: { label: 'High', size: 1100, cells: 65_536, dpr: 2, note: 'Default' },
  ultra: { label: 'Ultra', size: 1600, cells: 131_072, dpr: 2, note: 'Discrete GPU' },
};

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'ok' | 'error';
}

/** What the Media panel shows about the camera. */
export interface CameraUi {
  /** A request is open: the browser may be showing its permission prompt. */
  asking: boolean;
  /** Why the last attempt failed, and what to do about it (stays until the next attempt). */
  error: { message: string; hint: string } | null;
  /** The cameras on offer once one has been allowed, and the one in use. */
  devices: CameraDevice[];
  deviceId: string;
}

const NO_CAMERA: CameraUi = { asking: false, error: null, devices: [], deviceId: '' };

export interface UiState {
  selection: Selection;
  leftTab: LeftTab;
  category: EffectCategory | 'All';
  search: string;
  zoom: 'fit' | number;
  compare: boolean;
  exportOpen: boolean;
  settingsOpen: boolean;
  diagnostics: boolean;
  advanced: boolean;
  selectedKey: { trackId: string; index: number } | null;
  sourceLabel: string;
  sourceKind: string | null;
  loading: boolean;
  webcam: boolean;
  camera: CameraUi;
  /** Does the art react to the cursor in the preview (the cursor effect, the interactive effects, clicks)? A preference, not part of the project. */
  cursorFx: boolean;
  /** Do the effect cards and the intro / outro picker play a short animation while the pointer is over them? A preference. */
  hoverPreviews: boolean;
  toast: Toast | null;
  userPresets: Preset[];
  quality: Quality;
  playback: PlaybackState;
  engineReady: boolean;
  /** Which picture the effect cards are previewed on, and a counter that changes when that picture does. */
  previewSource: PreviewSource;
  previewVersion: number;
}

export interface ProjectFile {
  format: 'ascii-studio-project';
  version: 1;
  name: string;
  settings: StudioSettings;
  effects: EffectEntry[];
  timeline: Timeline;
  presetId: string | null;
  /** Added after the first release of the file format; absent = 1. */
  detail?: number;
  /** Added with the intro / outro feature; absent = none. */
  intro?: TransitionSpec;
  outro?: TransitionSpec;
}

const HISTORY_LIMIT = 120;
const COALESCE_MS = 700;
const PREFS_KEY = 'ascii-studio.prefs.v1';

const defaultPreset = BUILTIN_PRESETS[0]!;

function freshDoc(): Doc {
  const r = resolvePreset(defaultPreset);
  return { name: 'Untitled', settings: r.settings, effects: r.effects, timeline: r.timeline, presetId: defaultPreset.id, detail: r.detail, intro: r.intro ?? null, outro: r.outro ?? null };
}

function docFromJson(raw: unknown): Doc | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const { entries } = normalizeEntries(r.effects);
  return {
    name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 80) : 'Untitled',
    settings: normalizeStudioSettings(r.settings),
    effects: entries,
    timeline: normalizeTimeline(r.timeline, new Set(entries.map((e) => e.id))),
    presetId: typeof r.presetId === 'string' ? r.presetId : null,
    detail: normalizeDetail(typeof r.detail === 'number' ? r.detail : 1),
    intro: normalizeTransition(r.intro),
    outro: normalizeTransition(r.outro),
  };
}

function loadPrefs(): Partial<Pick<UiState, 'quality' | 'diagnostics' | 'advanced' | 'cursorFx' | 'hoverPreviews'>> {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<UiState>;
  } catch {
    return {};
  }
}

/** What the Media panel says when the camera could not be started: the reason, and what to do about it. */
async function cameraHelp(e: unknown): Promise<{ message: string; hint: string }> {
  const code = e instanceof CameraError ? e.code : 'failed';
  const message = e instanceof Error ? e.message : String(e);
  const origin = typeof location === 'undefined' ? 'this page' : location.origin;
  switch (code) {
    case 'denied': {
      let state = '';
      try {
        state = (await navigator.permissions.query({ name: 'camera' } as unknown as PermissionDescriptor)).state;
      } catch {
        /* not every browser can say */
      }
      return {
        message,
        hint:
          state === 'prompt'
            ? 'The permission prompt was closed or refused. Press Start webcam again and choose Allow.'
            : `The camera is blocked for this page. Click the camera or lock icon beside the address bar, choose Allow, then press Start webcam again. Browsers built into other apps (a preview pane, for example) often block the camera completely: open ${origin} in Chrome, Edge or Firefox instead.`,
      };
    }
    case 'insecure':
      return { message, hint: 'Open the Studio from https:// or from http://localhost. A plain http:// network address cannot use the camera.' };
    case 'unsupported':
      return { message, hint: 'Use a current version of Chrome, Edge, Firefox or Safari.' };
    case 'not-found':
      return { message, hint: 'Connect or enable a camera, then press Start webcam again.' };
    case 'busy':
      return { message, hint: 'Close other apps or tabs that are using the camera (video calls, camera apps), then press Start webcam again.' };
    default:
      return { message, hint: 'Press Start webcam to try again, or pick another source.' };
  }
}

// ------------------------------------------------------------------------------------------------
// Store
// ------------------------------------------------------------------------------------------------

class Store {
  engine: AsciiEngine | null = null;

  private doc: Doc;
  private ui: UiState;
  private docListeners = new Set<() => void>();
  private uiListeners = new Set<() => void>();
  private past: Doc[] = [];
  private future: Doc[] = [];
  private lastKey = '';
  private lastAt = 0;
  private saveTimer = 0;
  private toastTimer = 0;
  private toastId = 0;
  private cleanup: (() => void)[] = [];
  private lastMedia: { file?: File; url?: string } | null = null;

  constructor() {
    let doc: Doc | null = null;
    const saved = loadProjectJson();
    if (saved) {
      try {
        doc = docFromJson(JSON.parse(saved));
      } catch {
        doc = null;
      }
    }
    this.doc = doc ?? freshDoc();
    const prefs = loadPrefs();
    this.ui = {
      selection: { kind: 'source' },
      leftTab: 'presets',
      category: 'All',
      search: '',
      zoom: 'fit',
      compare: false,
      exportOpen: false,
      settingsOpen: false,
      diagnostics: prefs.diagnostics ?? true,
      advanced: prefs.advanced ?? false,
      selectedKey: null,
      sourceLabel: '',
      sourceKind: null,
      loading: false,
      webcam: false,
      camera: NO_CAMERA,
      cursorFx: prefs.cursorFx !== false,
      hoverPreviews: prefs.hoverPreviews !== false,
      toast: null,
      userPresets: loadUserPresets(),
      quality: prefs.quality ?? 'high',
      playback: { playing: false, time: 0, duration: this.doc.timeline.duration, loop: this.doc.timeline.loop, speed: 1 },
      engineReady: false,
      previewSource: 'sample',
      previewVersion: 0,
    };
  }

  // ---- subscriptions ---------------------------------------------------------------------------

  getDoc = (): Doc => this.doc;
  getUi = (): UiState => this.ui;
  subscribeDoc = (l: () => void): (() => void) => {
    this.docListeners.add(l);
    return () => this.docListeners.delete(l);
  };
  subscribeUi = (l: () => void): (() => void) => {
    this.uiListeners.add(l);
    return () => this.uiListeners.delete(l);
  };
  private emitDoc(): void {
    for (const l of [...this.docListeners]) l();
  }
  private emitUi(): void {
    for (const l of [...this.uiListeners]) l();
  }

  setUi(patch: Partial<UiState>): void {
    this.ui = { ...this.ui, ...patch };
    if ('quality' in patch || 'diagnostics' in patch || 'advanced' in patch || 'cursorFx' in patch || 'hoverPreviews' in patch) {
      try {
        localStorage.setItem(
          PREFS_KEY,
          JSON.stringify({ quality: this.ui.quality, diagnostics: this.ui.diagnostics, advanced: this.ui.advanced, cursorFx: this.ui.cursorFx, hoverPreviews: this.ui.hoverPreviews }),
        );
      } catch {
        /* ignore */
      }
    }
    this.emitUi();
  }

  toast(text: string, kind: Toast['kind'] = 'info'): void {
    window.clearTimeout(this.toastTimer);
    this.setUi({ toast: { id: ++this.toastId, text, kind } });
    this.toastTimer = window.setTimeout(() => this.setUi({ toast: null }), kind === 'error' ? 7000 : 3500);
  }

  // ---- document + history ----------------------------------------------------------------------

  private syncEngine(prev: Doc | null, next: Doc): void {
    const e = this.engine;
    if (!e) return;
    if (!prev || next.settings !== prev.settings) e.setSettings(next.settings);
    if (!prev || next.effects !== prev.effects) e.setEffects(next.effects);
    if (!prev || next.intro !== prev.intro || next.outro !== prev.outro) e.setTransitions(next.intro, next.outro);
    if (!prev || next.timeline !== prev.timeline) e.setTimeline(next.timeline);
    if (!prev || next.detail !== prev.detail) e.setDetail(next.detail);
  }

  private apply(next: Doc): void {
    const prev = this.doc;
    this.doc = next;
    this.syncEngine(prev, next);
    const sel = this.ui.selection;
    // The intro / outro rows are always there (an empty slot shows its style picker), so only an effect can disappear.
    if (sel.kind === 'effect' && !next.effects.some((x) => x.id === sel.id)) this.ui = { ...this.ui, selection: { kind: 'source' } };
    if (this.ui.selectedKey && !next.timeline.tracks.some((t) => t.id === this.ui.selectedKey!.trackId)) this.ui = { ...this.ui, selectedKey: null };
    this.emitDoc();
    this.emitUi();
    this.scheduleSave();
  }

  /** Record `next` as a new history step. Edits with the same `key` within 700 ms share one step. */
  commit(next: Doc, key?: string): void {
    const prev = this.doc;
    if (next === prev) return;
    const now = performance.now();
    const merge = key !== undefined && key === this.lastKey && now - this.lastAt < COALESCE_MS && this.past.length > 0;
    if (!merge) {
      this.past.push(prev);
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
    }
    this.future = [];
    this.lastKey = key ?? '';
    this.lastAt = now;
    this.apply(next);
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(): void {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(this.doc);
    this.lastKey = '';
    this.apply(prev);
  }

  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.doc);
    this.lastKey = '';
    this.apply(next);
  }

  private scheduleSave(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => saveProjectJson(JSON.stringify(this.toProjectFile())), 600);
  }

  toProjectFile(): ProjectFile {
    const d = this.doc;
    return {
      format: 'ascii-studio-project',
      version: 1,
      name: d.name,
      settings: d.settings,
      effects: d.effects,
      timeline: d.timeline,
      presetId: d.presetId,
      ...(d.detail > 1 ? { detail: d.detail } : {}),
      ...(d.intro ? { intro: d.intro } : {}),
      ...(d.outro ? { outro: d.outro } : {}),
    };
  }

  // ---- settings --------------------------------------------------------------------------------

  private currentTime(): number {
    return Math.min(this.engine?.time ?? 0, this.doc.timeline.duration);
  }

  /** Set one Asciify setting by dotted path. If the setting is keyframed, the edit becomes a key at the playhead. */
  setControl(path: string, value: KeyValue): void {
    const d = this.doc;
    const settings = normalizeStudioSettings(mergeDeep(d.settings as StudioInput, patchOf(path, value)));
    let timeline = d.timeline;
    const target: TrackTarget = { kind: 'setting', path };
    if (findTrack(timeline, target)) timeline = upsertKey(timeline, target, this.currentTime(), (getPath(settings, path) as KeyValue) ?? value);
    this.commit({ ...d, settings, timeline, presetId: d.presetId }, `s:${path}`);
  }

  patchSettings(patch: StudioInput, key?: string): void {
    const d = this.doc;
    this.commit({ ...d, settings: normalizeStudioSettings(mergeDeep(d.settings as StudioInput, patch)) }, key);
  }

  resetControl(path: string): void {
    const def = getPath(DEFAULT_STUDIO_SETTINGS, path);
    if (path === 'cellSize' && typeof def === 'number') return this.setCellSize(def);
    if (def !== undefined) this.setControl(path, def as KeyValue);
  }

  /**
   * Cell size as the user sees it (px relative to the preview, 1–60). Below Asciify's 3 px minimum the picture is
   * rendered at a higher internal resolution instead (see engine/detail.ts), so the document keeps Asciify's cell
   * size (≥3) and a `detail` factor. Any cell-size keyframes are left alone (they hold Asciify units).
   */
  setCellSize(v: number): void {
    const { cellSize, detail } = splitCell(v);
    const d = this.doc;
    const settings = normalizeStudioSettings(mergeDeep(d.settings as StudioInput, { cellSize }));
    this.commit({ ...d, settings, detail }, 's:cellSize');
  }

  setName(name: string): void {
    this.commit({ ...this.doc, name: name.slice(0, 80) }, 'name');
  }

  // ---- effects ---------------------------------------------------------------------------------

  addEffect(effectId: string): void {
    if (!getEffect(effectId)) return;
    const entry = createEntry(effectId);
    this.commit({ ...this.doc, effects: [...this.doc.effects, entry] });
    this.setUi({ selection: { kind: 'effect', id: entry.id } });
  }

  private mapEffects(fn: (e: readonly EffectEntry[]) => EffectEntry[], key?: string): void {
    this.commit({ ...this.doc, effects: fn(this.doc.effects) }, key);
  }

  removeEffect(id: string): void {
    this.commit({ ...this.doc, effects: removeEntry(this.doc.effects, id), timeline: dropEntryTracks(this.doc.timeline, id) });
  }
  moveEffect(id: string, toIndex: number): void {
    this.mapEffects((e) => moveEntry(e, id, toIndex));
  }
  duplicateEffect(id: string): void {
    const before = new Set(this.doc.effects.map((e) => e.id));
    this.mapEffects((e) => duplicateEntry(e, id));
    const added = this.doc.effects.find((e) => !before.has(e.id));
    if (added) this.setUi({ selection: { kind: 'effect', id: added.id } });
  }
  toggleEffect(id: string): void {
    const e = this.doc.effects.find((x) => x.id === id);
    if (e) this.mapEffects((all) => setEnabled(all, id, !e.enabled));
  }
  setEffectIntensity(id: string, v: number): void {
    let timeline = this.doc.timeline;
    const target: TrackTarget = { kind: 'effect', entry: id, param: 'intensity' };
    if (findTrack(timeline, target)) timeline = upsertKey(timeline, target, this.currentTime(), v);
    this.commit({ ...this.doc, effects: setIntensity(this.doc.effects, id, v), timeline }, `i:${id}`);
  }
  setEffectParam(id: string, key: string, v: KeyValue): void {
    const effects = setParam(this.doc.effects, id, key, v);
    let timeline = this.doc.timeline;
    const target: TrackTarget = { kind: 'effect', entry: id, param: key };
    const stored = effects.find((e) => e.id === id)?.params[key];
    if (stored !== undefined && findTrack(timeline, target)) timeline = upsertKey(timeline, target, this.currentTime(), stored);
    this.commit({ ...this.doc, effects, timeline }, `p:${id}:${key}`);
  }
  resetEffect(id: string): void {
    this.mapEffects((e) => resetParams(e, id));
  }
  setEffectClock(id: string, patch: Partial<EffectClock>): void {
    this.mapEffects((e) => setClock(e, id, patch), `c:${id}:${Object.keys(patch).join(',')}`);
  }
  restartEffect(id: string): void {
    this.mapEffects((e) => restartEntry(e, id, this.engine?.time ?? 0));
  }
  pauseEffect(id: string): void {
    this.mapEffects((e) => pauseEntry(e, id, this.engine?.time ?? 0));
  }
  resumeEffect(id: string): void {
    this.mapEffects((e) => resumeEntry(e, id, this.engine?.time ?? 0));
  }
  select(sel: Selection): void {
    this.setUi({ selection: sel });
  }

  // ---- intro / outro ---------------------------------------------------------------------------

  private withSlot(d: Doc, kind: TransitionKind, spec: TransitionSpec | null): Doc {
    return kind === 'intro' ? { ...d, intro: spec } : { ...d, outro: spec };
  }

  /**
   * Choose the style of the intro or outro (`null` empties the slot). A new style keeps the previous duration and easing,
   * and plays at once so it can be judged.
   */
  setTransition(kind: TransitionKind, effectId: string | null): void {
    const d = this.doc;
    const current = d[kind];
    if (effectId === null) {
      if (current) this.commit(this.withSlot(d, kind, null));
      return;
    }
    if (current?.effect === effectId) {
      this.setUi({ selection: { kind } });
      return;
    }
    let spec: TransitionSpec;
    try {
      spec = createTransition(effectId, current);
    } catch {
      return;
    }
    this.commit(this.withSlot(d, kind, spec));
    this.setUi({ selection: { kind } });
    this.previewTransition(kind);
  }

  setTransitionParam(kind: TransitionKind, key: string, v: ParamValue): void {
    const d = this.doc;
    const cur = d[kind];
    const def = cur ? getEffect(cur.effect) : undefined;
    const pd = def ? findParam(def.parameterSchema, key) : undefined;
    if (!cur || !pd) return;
    const value = coerceParam(pd, v);
    if (value === undefined) return;
    this.commit(this.withSlot(d, kind, { ...cur, params: { ...cur.params, [key]: value } }), `t:${kind}:${key}`);
  }

  resetTransition(kind: TransitionKind): void {
    const cur = this.doc[kind];
    if (cur) this.commit(this.withSlot(this.doc, kind, createTransition(cur.effect)));
  }

  /** Play the intro from its start, or the outro from half a second before it begins, so the change can be judged. */
  previewTransition(kind: TransitionKind): void {
    const e = this.engine;
    const spec = this.doc[kind];
    if (!e || !spec) return;
    const total = this.doc.timeline.duration;
    const at = kind === 'intro' ? 0 : Math.max(0, total - transitionLength(spec, total) - 0.5);
    void e.seek(at).then(() => e.play());
  }

  // ---- timeline --------------------------------------------------------------------------------

  editTimeline(fn: (t: Timeline) => Timeline, key?: string): void {
    this.commit({ ...this.doc, timeline: fn(this.doc.timeline) }, key);
  }

  setDuration(seconds: number): void {
    this.editTimeline((t) => setTimelineDuration(t, seconds), 'duration');
  }
  setLoop(loop: boolean): void {
    this.editTimeline((t) => setTimelineLoop(t, loop));
  }

  /** Add a key at the playhead, or remove the one that is there. */
  toggleKey(target: TrackTarget, value: KeyValue): void {
    const tl = this.doc.timeline;
    const tr = findTrack(tl, target);
    const t = this.currentTime();
    const idx = tr ? keyIndexAt(tr, t) : -1;
    this.editTimeline(() => (tr && idx >= 0 ? removeKey(tl, tr.id, idx) : upsertKey(tl, target, t, value)));
  }

  // ---- presets ---------------------------------------------------------------------------------

  applyPreset(p: Preset): void {
    const s = this.doc.settings;
    const r = resolvePreset(p, { aspectRatio: s.aspectRatio, crop: s.crop });
    // A preset without an intro / outro keeps the project's own: they describe how the piece enters and leaves, not its look.
    this.commit({ ...this.doc, settings: r.settings, effects: r.effects, timeline: r.timeline, presetId: p.id, detail: r.detail, intro: r.intro ?? this.doc.intro, outro: r.outro ?? this.doc.outro });
    this.setUi({ selection: { kind: 'source' }, selectedKey: null });
    if (r.issues.length) this.toast(`${p.name}: ${r.issues[0]}`, 'error');
  }

  saveUserPreset(name: string): void {
    const d = this.doc;
    const p = presetFromState(name, { settings: d.settings, effects: d.effects, timeline: d.timeline, detail: d.detail, intro: d.intro, outro: d.outro });
    const list = [...this.ui.userPresets, p];
    this.setUi({ userPresets: list });
    if (!saveUserPresets(list)) this.toast('The preset was kept for this session, but the browser refused to store it.', 'error');
    else this.toast(`Saved preset “${p.name}”.`, 'ok');
    this.commit({ ...d, presetId: p.id });
  }

  deleteUserPreset(id: string): void {
    const list = this.ui.userPresets.filter((p) => p.id !== id);
    this.setUi({ userPresets: list });
    saveUserPresets(list);
  }

  exportPreset(p: Preset): void {
    downloadBlob(new Blob([serializePreset(p)], { type: 'application/json' }), `${p.id}.asciipreset.json`);
  }

  // ---- project files ---------------------------------------------------------------------------

  newProject(): void {
    this.commit({ ...freshDoc() });
    this.setUi({ selection: { kind: 'source' }, selectedKey: null });
    this.toast('New project.', 'info');
  }

  saveProjectFile(): void {
    const file = this.toProjectFile();
    saveProjectJson(JSON.stringify(file));
    const safe = this.doc.name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'project';
    downloadBlob(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }), `${safe}.asciistudio.json`);
    this.toast('Project file downloaded. The media file is not included — it stays in this browser.', 'ok');
  }

  /** Import a project file or a preset file. */
  async importFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      if (text.length > 5_000_000) throw new Error('File is too large.');
      const raw = JSON.parse(text) as Record<string, unknown>;
      if (raw.format === 'ascii-studio-project') {
        const doc = docFromJson(raw);
        if (!doc) throw new Error('Not a valid project file.');
        this.commit(doc);
        this.setUi({ selection: { kind: 'source' }, selectedKey: null });
        this.toast(`Opened “${doc.name}”.`, 'ok');
        return;
      }
      const preset = parsePreset(text) ?? normalizePreset(raw);
      if (!preset) throw new Error('This file is neither an ASCII Studio project nor a preset.');
      const list = [...this.ui.userPresets.filter((p) => p.id !== preset.id), preset];
      this.setUi({ userPresets: list, leftTab: 'presets' });
      saveUserPresets(list);
      this.applyPreset(preset);
      this.toast(`Imported preset “${preset.name}”.`, 'ok');
    } catch (e) {
      this.toast(`Import failed: ${e instanceof Error ? e.message : String(e)}`, 'error');
    }
  }

  // ---- engine + sources ------------------------------------------------------------------------

  attachEngine(engine: AsciiEngine): void {
    this.detachEngine();
    this.engine = engine;
    engine.setPointerEnabled(this.ui.cursorFx);
    this.applyQuality(this.ui.quality);
    this.syncEngine(null, this.doc);
    this.cleanup.push(
      engine.events.on('playback', (p) => this.setUi({ playback: p })),
      engine.events.on('source', () => {
        if (this.ui.previewSource === 'current') this.refreshPreview();
      }),
      engine.events.on('error', (e) => this.toast(e.message, 'error')),
      engine.effects.events.on('error', ({ effect, error }) => this.toast(`Effect “${effect}” failed and was skipped: ${error.message}`, 'error')),
    );
    this.setUi({ engineReady: true, playback: { playing: engine.playing, time: engine.time, duration: engine.duration, loop: engine.loop, speed: 1 } });
    void this.restoreSource();
  }

  /** Choose the picture the effect cards are previewed on: the bundled sample or the user's own picture. */
  setPreviewSource(mode: PreviewSource): void {
    this.setUi({ previewSource: mode });
    this.refreshPreview();
  }

  private refreshPreview(): void {
    const snap = this.ui.previewSource === 'current' ? this.snapshotSource() : null;
    EffectPreviewer.get().setSource(snap ? 'current' : 'sample', snap);
    this.setUi({ previewVersion: this.ui.previewVersion + 1 });
  }

  /** A small copy of the current source picture for previews (null while nothing is loaded). */
  private snapshotSource(): HTMLCanvasElement | null {
    const e = this.engine;
    const src = e?.source;
    if (!e || !src || !src.width || !src.height) return null;
    const k = Math.min(1, 480 / Math.max(src.width, src.height));
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(src.width * k));
    c.height = Math.max(2, Math.round(src.height * k));
    try {
      c.getContext('2d')!.drawImage(src.frame(e.time) as CanvasImageSource, 0, 0, c.width, c.height);
    } catch {
      return null;
    }
    return c;
  }

  detachEngine(): void {
    for (const off of this.cleanup.splice(0)) off();
    this.engine = null;
    this.setUi({ engineReady: false });
  }

  private async restoreSource(): Promise<void> {
    const stored = await loadMedia();
    if (stored && this.engine) {
      const file = new File([stored.blob], stored.name, { type: stored.type });
      if (await this.openSource(file, false)) return;
    }
    await this.loadDemo();
  }

  private async openSource(input: File | string, persist: boolean): Promise<boolean> {
    const engine = this.engine;
    if (!engine) return false;
    this.setUi({ loading: true });
    try {
      const src = await engine.loadSource(input);
      this.lastMedia = typeof input === 'string' ? { url: input } : { file: input };
      this.afterSource(src);
      if (persist && typeof input !== 'string') void saveMedia({ name: input.name, type: input.type, blob: input }).catch(() => undefined);
      return true;
    } catch (e) {
      this.toast(`Could not load the media: ${e instanceof Error ? e.message : String(e)}`, 'error');
      return false;
    } finally {
      this.setUi({ loading: false });
    }
  }

  private afterSource(src: FrameSource): void {
    const engine = this.engine!;
    this.setUi({ sourceLabel: `${src.name} · ${src.kind} · ${src.width}×${src.height}`, sourceKind: src.kind, webcam: src.kind === 'webcam' });
    const d = this.doc;
    if (src.duration > 0 && d.timeline.tracks.length === 0 && Math.abs(d.timeline.duration - src.duration) > 0.01) {
      this.commit({ ...d, timeline: setTimelineDuration(d.timeline, src.duration) });
    }
    engine.play();
  }

  async loadFile(file: File): Promise<void> {
    await this.openSource(file, true);
  }

  async loadDemo(): Promise<void> {
    await this.openSource(DEMO_URL, false);
    if (this.engine?.source) this.setUi({ sourceLabel: `${DEMO_NAME} · demo · ${this.engine.source.width}×${this.engine.source.height}` });
  }

  /** Ticket of the camera request in flight; a request whose ticket is stale (cancelled, or replaced by a newer one) releases the camera it gets. */
  private camTicket = 0;

  /**
   * Start the camera (the default one, or `deviceId`). The browser may sit on its permission prompt for a while, so the
   * request is shown in the Media panel and can be cancelled; a failure stays on screen with what to do about it.
   */
  async startWebcam(deviceId?: string): Promise<void> {
    const engine = this.engine;
    if (!engine) return;
    const ticket = ++this.camTicket;
    this.setUi({ camera: { ...this.ui.camera, asking: true, error: null } });
    let cam: WebcamFrameSource | null = null;
    try {
      cam = await WebcamFrameSource.start({
        ...(deviceId ? { deviceId } : {}),
        onEnded: () => {
          if (this.engine?.source !== cam) return;
          this.toast('The camera stopped (it was unplugged, or another app took it).', 'error');
          void this.stopWebcam();
        },
      });
      if (ticket !== this.camTicket) {
        cam.destroy(); // cancelled while the browser was still asking
        return;
      }
      this.setUi({ loading: true });
      await engine.loadSource(cam);
      this.afterSource(cam);
      const devices = await WebcamFrameSource.devices();
      if (ticket === this.camTicket) this.setUi({ camera: { asking: false, error: null, devices, deviceId: cam.deviceId } });
    } catch (e) {
      cam?.destroy();
      if (ticket !== this.camTicket) return;
      const error = await cameraHelp(e);
      this.setUi({ camera: { ...this.ui.camera, asking: false, error } });
      this.toast(error.message, 'error');
    } finally {
      if (ticket === this.camTicket) this.setUi({ loading: false, camera: { ...this.ui.camera, asking: false } });
    }
  }

  /** Give up waiting for the camera permission (a late answer is released straight away). */
  cancelWebcam(): void {
    this.camTicket++;
    this.setUi({ camera: { ...this.ui.camera, asking: false, error: null }, loading: false });
  }

  async stopWebcam(): Promise<void> {
    this.camTicket++;
    const m = this.lastMedia;
    if (m?.file) await this.openSource(m.file, false);
    else await this.loadDemo();
    this.setUi({ webcam: false, camera: NO_CAMERA });
  }

  /** Turn the art's reaction to the cursor on or off (kept across visits). */
  setCursorFx(on: boolean): void {
    this.setUi({ cursorFx: on });
    this.engine?.setPointerEnabled(on);
  }

  async loadThree(shape: ThreeShape): Promise<void> {
    const engine = this.engine;
    if (!engine) return;
    this.setUi({ loading: true });
    try {
      const src = await ThreeSceneSource.createPrimitive(shape);
      await engine.loadSource(src);
      this.afterSource(src);
    } catch (e) {
      this.toast(`Could not create the 3D source: ${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      this.setUi({ loading: false });
    }
  }

  async clearStoredProject(): Promise<void> {
    clearProjectJson();
    this.toast('Saved project data removed from this browser.', 'info');
  }

  applyQuality(q: Quality): void {
    const p = QUALITY_PRESETS[q];
    const e = this.engine;
    if (e) {
      e.setPreviewSize(p.size);
      e.setMaxCells(p.cells);
      e.setPixelRatio(Math.min(p.dpr, window.devicePixelRatio || 1));
    }
    this.setUi({ quality: q });
  }
}

export const store = new Store();
