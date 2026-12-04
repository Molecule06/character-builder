/**
 * Application state and the oversight workflow:
 *
 *   idle → perceiving → proposing → awaiting (human decision) → executing → review
 *
 * Nothing moves the arm without `approve()` being called — by a person, or by
 * the clearly-labelled auto-approve used in cinematic demo mode.
 */
import { create } from 'zustand';
import { engine, type ExecutionResult } from '../sim/engine';
import { ARM } from '../sim/kinematics';
import { SPECS, TABLE } from '../sim/objects';
import { segmentStarts } from '../sim/planner';
import { evaluateCandidates, type Candidate, type Evaluation } from '../sim/rollout';
import { Rng } from '../sim/rng';
import { SCENARIOS, type Scenario } from '../sim/scenarios';
import type { Phase, SceneState } from '../sim/types';
import { initPhysics } from '../sim/world';

export type Stage = 'loading' | 'idle' | 'perceiving' | 'proposing' | 'awaiting' | 'executing' | 'review';
export type CameraPreset = 'hero' | 'front' | 'top' | 'side' | 'close';
export type Aspect = 'free' | '16:9' | '9:16' | '1:1';

export interface LogEntry {
  id: number;
  actor: 'human' | 'system' | 'auto';
  text: string;
}

interface State {
  stage: Stage;
  scenario: Scenario;
  taskId: string;
  target: [number, number];
  perceived: SceneState | null;
  /** Synthetic perception error per object, metres (x, z). */
  offsets: Record<string, [number, number]>;
  evaluation: Evaluation | null;
  progress: number;
  selectedId: string | null;
  hoverId: string | null;
  approved: Candidate | null;
  markers: { t: number; phase: Phase }[];
  result: ExecutionResult | null;
  paused: boolean;
  playing: boolean;
  samples: number;
  sigmaMm: number;
  showBoxes: boolean;
  showPaths: boolean;
  showGhosts: boolean;
  dragging: boolean;
  camera: { preset: CameraPreset; nonce: number };
  cinematic: boolean;
  aspect: Aspect;
  recording: boolean;
  panel: 'none' | 'scene' | 'integrity';
  log: LogEntry[];
  runs: number;
}

const first = SCENARIOS[0];
let logId = 0;

export const useStore = create<State>(() => ({
  stage: 'loading',
  scenario: first,
  taskId: first.taskObject,
  target: first.target,
  perceived: null,
  offsets: {},
  evaluation: null,
  progress: 0,
  selectedId: null,
  hoverId: null,
  approved: null,
  markers: [],
  result: null,
  paused: false,
  playing: false,
  samples: 8,
  sigmaMm: 2,
  showBoxes: true,
  showPaths: true,
  showGhosts: true,
  dragging: false,
  camera: { preset: 'hero', nonce: 0 },
  cinematic: false,
  aspect: 'free',
  recording: false,
  panel: 'none',
  log: [],
  runs: 0,
}));

const set = useStore.setState;
const get = useStore.getState;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function log(actor: LogEntry['actor'], text: string) {
  set((s) => ({ log: [{ id: ++logId, actor, text }, ...s.log].slice(0, 30) }));
}

export async function boot() {
  await initPhysics();
  loadScenario(get().scenario.id);
}

export function loadScenario(id: string) {
  const scenario = SCENARIOS.find((s) => s.id === id) ?? first;
  engine.load(scenario);
  set({
    stage: 'idle',
    scenario,
    taskId: scenario.taskObject,
    target: scenario.target,
    perceived: null,
    offsets: {},
    evaluation: null,
    selectedId: null,
    hoverId: null,
    approved: null,
    markers: [],
    result: null,
    paused: false,
    playing: false,
  });
}

export const resetScenario = () => loadScenario(get().scenario.id);

/** Any edit to the scene makes existing predictions stale. */
export function invalidate() {
  const s = get();
  if (s.stage === 'executing' || s.stage === 'perceiving' || s.stage === 'proposing' || s.stage === 'loading') return;
  engine.playbackT = null;
  set({ stage: 'idle', perceived: null, offsets: {}, evaluation: null, selectedId: null, hoverId: null, result: null, approved: null, markers: [], playing: false });
}

export function canEdit() {
  const s = get().stage;
  return s === 'idle' || s === 'awaiting' || s === 'review';
}

export function selectTask(id: string) {
  const o = engine.view.objects.find((x) => x.id === id);
  if (!o || !SPECS[o.kind].grasp || !canEdit() || get().taskId === id) return;
  invalidate();
  set({ taskId: id });
}

/** Clamp a table point to the area the arm can reach. */
export function clampReach(x: number, z: number): [number, number] {
  x = Math.min(TABLE.halfX - 0.06, Math.max(-TABLE.halfX + 0.06, x));
  z = Math.min(TABLE.halfZ - 0.06, Math.max(-TABLE.halfZ + 0.06, z));
  const dx = x - ARM.base[0];
  const dz = z - ARM.base[2];
  const r = Math.hypot(dx, dz) || 1e-6;
  const c = Math.min(ARM.maxReach - 0.1, Math.max(ARM.minReach + 0.04, r));
  return [ARM.base[0] + (dx / r) * c, ARM.base[2] + (dz / r) * c];
}

export function setTarget(x: number, z: number) {
  if (!canEdit()) return;
  if (get().stage !== 'idle') invalidate();
  set({ target: clampReach(x, z) });
}

export function moveObject(id: string, x: number, z: number) {
  if (!canEdit()) return;
  if (get().stage !== 'idle') invalidate();
  const [cx, cz] = clampReach(x, z);
  engine.moveObject(id, cx, cz);
}

export async function perceiveAndPropose() {
  const s = get();
  if (s.stage !== 'idle' && s.stage !== 'review') return;
  engine.playbackT = null;
  set({ stage: 'perceiving', evaluation: null, result: null, approved: null, markers: [], playing: false, progress: 0 });
  // Simulated perception: ground-truth state from the simulator plus Gaussian
  // noise. There is no camera model or detector in this build.
  const truth = engine.state();
  const rng = new Rng(s.scenario.seed * 97 + s.runs * 13 + 5);
  const sigma = s.sigmaMm / 1000;
  const offsets: Record<string, [number, number]> = {};
  const perceived: SceneState = {
    objects: truth.objects.map((o) => {
      const d: [number, number] = [rng.normal() * sigma, rng.normal() * sigma];
      offsets[o.id] = d;
      return { ...o, p: [o.p[0] + d[0], o.p[1], o.p[2] + d[1]] };
    }),
  };
  set({ perceived, offsets, runs: s.runs + 1 });
  await wait(900);
  set({ stage: 'proposing' });
  const evaluation = await evaluateCandidates({
    perceived,
    q: engine.view.q,
    from: engine.pose,
    objectId: s.taskId,
    targetXZ: get().target,
    samples: s.samples,
    sigma,
    seed: s.scenario.seed + s.runs,
    onProgress: (d, t) => set({ progress: d / t }),
  });
  await wait(250);
  if (get().stage !== 'proposing') return;
  set({ stage: 'awaiting', evaluation, selectedId: evaluation.candidates[0].id });
  log('system', `Proposed ${evaluation.candidates.length} plans from ${evaluation.rollouts} physics rollouts (${evaluation.ms.toFixed(0)} ms).`);
}

export function approve(actor: 'human' | 'auto' = 'human') {
  const s = get();
  const cand = s.evaluation?.candidates.find((c) => c.id === s.selectedId);
  if (s.stage !== 'awaiting' || !cand || !s.evaluation) return;
  const top = s.evaluation.candidates[0];
  log(actor, cand.id === top.id ? `Approved the top-ranked plan “${cand.strategy.name}”.` : `Overrode the ranking: approved “${cand.strategy.name}” instead of “${top.strategy.name}”.`);
  engine.onFinish = (result) => {
    set({ stage: 'review', result, paused: false });
    log('system', result.aborted ? 'Execution stopped by operator; arm retracted.' : result.outcome.success ? 'Execution finished within all tolerances.' : 'Execution finished outside tolerance.');
  };
  engine.start(cand.plan, s.evaluation.target);
  set({ stage: 'executing', approved: cand, markers: segmentStarts(cand.plan), paused: false, hoverId: null });
}

export function reject() {
  if (get().stage !== 'awaiting') return;
  log('human', 'Rejected all proposed plans.');
  invalidate();
}

export function togglePause() {
  if (get().stage !== 'executing') return;
  engine.paused = !engine.paused;
  set({ paused: engine.paused });
  log('human', engine.paused ? 'Paused execution.' : 'Resumed execution.');
}

export function stopAndRetract() {
  if (get().stage !== 'executing') return;
  engine.abort();
  set({ paused: false });
  log('human', 'Intervened: stop and retract.');
}

export function setPlayback(t: number | null, playing = false) {
  if (get().stage !== 'review') return;
  engine.playbackT = t;
  set({ playing });
}

export function setCamera(preset: CameraPreset) {
  set((s) => ({ camera: { preset, nonce: s.camera.nonce + 1 } }));
}

export function nextScenario() {
  const i = SCENARIOS.findIndex((s) => s.id === get().scenario.id);
  loadScenario(SCENARIOS[(i + 1) % SCENARIOS.length].id);
}

// ── Capture ────────────────────────────────────────────────────────────────
let recorder: MediaRecorder | null = null;

/**
 * Record a clip. 'view' captures the WebGL canvas only (clean plate, exact
 * aspect ratio). 'tab' asks the browser to capture this tab, so captions,
 * perception labels and the pipeline strip are included.
 */
export async function toggleRecording(source: 'view' | 'tab' = 'view') {
  if (recorder) {
    recorder.stop();
    return;
  }
  const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
  if (!canvas || typeof MediaRecorder === 'undefined') return;
  let stream: MediaStream;
  if (source === 'tab') {
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60 }, audio: false, preferCurrentTab: true } as DisplayMediaStreamOptions);
    } catch {
      return; // permission declined
    }
  } else stream = canvas.captureStream(60);
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) return;
  const chunks: Blob[] = [];
  recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 16_000_000 });
  stream.getVideoTracks()[0].addEventListener('ended', () => recorder?.stop());
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    const url = URL.createObjectURL(new Blob(chunks, { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `predictive-robotics-studio-${get().scenario.id}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    stream.getTracks().forEach((t) => t.stop());
    recorder = null;
    set({ recording: false });
  };
  recorder.start();
  set({ recording: true });
}
