/**
 * Predictive rollouts.
 *
 * For every candidate strategy we fork the *perceived* scene into throw-away
 * physics worlds and run the full plan forward. One nominal rollout provides
 * the preview trajectory; N further rollouts randomise pose and physical
 * parameters to show how sensitive the outcome is.
 *
 * Honest labelling: these are physics simulations of a simplified scene, run
 * at a coarser timestep than the rendered world. The "k of N succeeded"
 * figure is a count of simulated outcomes, not a model confidence, and the
 * ranking is a hand-written heuristic — no learned model is involved.
 */
import { Quaternion } from 'three';
import { fkTool } from './kinematics';
import { SPECS } from './objects';
import { PlanRunner, STRATEGIES, planPickPlace, type Strategy } from './planner';
import { Rng } from './rng';
import { NOMINAL_PHYSICS, type Frame, type Outcome, type PhysicsPerturbation, type Plan, type SceneState, type ToolPose, type Vec3 } from './types';
import { SimWorld, tiltDeg } from './world';

export const ROLLOUT_DT = 1 / 60;
export const SETTLE_TIME = 1.4;

export const TOLERANCE = {
  place: 0.035,
  height: 0.015,
  tilt: 20,
  disturbance: 0.03,
};

/** Container (if any) whose footprint contains the target point. */
export function containerAt(state: SceneState, target: Vec3, ignoreId: string): string | null {
  for (const o of state.objects) {
    const r = SPECS[o.kind].containerRadius;
    if (r && o.id !== ignoreId && Math.hypot(o.p[0] - target[0], o.p[2] - target[2]) < r) return o.id;
  }
  return null;
}

export function measureOutcome(
  initial: SceneState,
  final: SceneState,
  plan: Plan,
  graspOk: boolean,
  duration: number,
  containerId: string | null,
  impact: number,
): Outcome {
  const obj = final.objects.find((o) => o.id === plan.objectId);
  const target = plan.target;
  if (!obj || !target) {
    return { graspOk, placeError: NaN, heightError: NaN, tilt: 0, disturbance: 0, disturbedId: null, impact, duration, success: false, finalPose: null };
  }
  const spec = SPECS[obj.kind];
  const container = containerId ? final.objects.find((o) => o.id === containerId) : null;
  const ref = container ? container.p : target;
  const placeError = Math.hypot(obj.p[0] - ref[0], obj.p[2] - ref[2]);
  const expectedY = container
    ? container.p[1] - SPECS[container.kind].restHeight + (target[1] - (initial.objects.find((o) => o.id === containerId)!.p[1] - SPECS[container.kind].restHeight)) + spec.restHeight
    : target[1] + spec.restHeight;
  const heightError = Math.abs(obj.p[1] - expectedY);
  const tilt = spec.ignoreTilt ? 0 : tiltDeg(obj.r);
  let disturbance = 0;
  let disturbedId: string | null = null;
  for (const o of final.objects) {
    if (o.id === obj.id) continue;
    const before = initial.objects.find((b) => b.id === o.id)!;
    let d = Math.hypot(o.p[0] - before.p[0], o.p[1] - before.p[1], o.p[2] - before.p[2]);
    if (!SPECS[o.kind].ignoreTilt && tiltDeg(o.r) > 30 && tiltDeg(before.r) < 10) d = Math.max(d, 0.05);
    if (d > disturbance) {
      disturbance = d;
      disturbedId = o.id;
    }
  }
  const placeTol = container ? SPECS[container.kind].containerRadius! : TOLERANCE.place;
  const success =
    graspOk && placeError < placeTol && heightError < TOLERANCE.height && tilt < TOLERANCE.tilt && disturbance < TOLERANCE.disturbance;
  return { graspOk, placeError, heightError, tilt, disturbance, disturbedId, impact, duration, success, finalPose: { p: obj.p, r: obj.r } };
}

export interface RolloutResult {
  outcome: Outcome;
  frames: Frame[];
  final: SceneState;
}

export function runRollout(
  state: SceneState,
  q: number[],
  plan: Plan,
  perturb: PhysicsPerturbation,
  record: boolean,
  containerId: string | null,
): RolloutResult {
  const sim = new SimWorld(state, q, plan.from.grip, perturb);
  const runner = new PlanRunner(sim, plan);
  const frames: Frame[] = [];
  const total = plan.duration + SETTLE_TIME;
  let n = 0;
  const m = fkTool(q);
  while (sim.time < total) {
    runner.step(ROLLOUT_DT);
    if (record && n++ % 2 === 0) {
      fkTool(sim.q, m);
      frames.push({
        t: sim.time,
        q: sim.q.slice(),
        grip: sim.grip,
        phase: runner.done ? 'settle' : runner.phase,
        objects: sim.ids.map((id) => sim.pose(id)),
        tcp: [m.elements[12], m.elements[13], m.elements[14]],
      });
    }
  }
  const final = sim.getState();
  const outcome = measureOutcome(state, final, plan, runner.graspOk, plan.duration, containerId, runner.impact);
  sim.dispose();
  return { outcome, frames, final };
}

export interface ScoreParts {
  success: number;
  disturbance: number;
  placement: number;
  impact: number;
  time: number;
}

export interface Candidate {
  id: string;
  strategy: Strategy;
  plan: Plan;
  nominal: Outcome;
  frames: Frame[];
  samples: Outcome[];
  successCount: number;
  meanPlaceError: number;
  maxDisturbance: number;
  meanImpact: number;
  score: number;
  parts: ScoreParts;
}

/**
 * Heuristic ranking. Hand-tuned weights over rollout statistics:
 *   +60 × fraction of rollouts that met every tolerance
 *   −25 × mean disturbance (saturating at 5 cm)
 *   −10 × mean placement error (saturating at 5 cm)
 *   −20 × mean post-release impact speed (saturating at 2 m/s)
 *   − 1 × plan duration in seconds
 */
export function scoreCandidate(samples: Outcome[], duration: number): { score: number; parts: ScoreParts } {
  const n = samples.length;
  const mean = (f: (o: Outcome) => number) => samples.reduce((a, o) => a + f(o), 0) / n;
  const sat = (v: number) => Math.min(1, (Number.isFinite(v) ? v : 0.05) / 0.05);
  const parts: ScoreParts = {
    success: 60 * mean((o) => (o.success ? 1 : 0)),
    disturbance: -25 * mean((o) => sat(o.disturbance)),
    placement: -10 * mean((o) => sat(o.placeError)),
    impact: -20 * mean((o) => Math.min(1, o.impact / 2)),
    time: -duration,
  };
  return { score: parts.success + parts.disturbance + parts.placement + parts.impact + parts.time, parts };
}

export function perturbState(state: SceneState, rng: Rng, sigma: number): SceneState {
  const q = new Quaternion();
  const dq = new Quaternion();
  return {
    objects: state.objects.map((o) => {
      q.set(o.r[0], o.r[1], o.r[2], o.r[3]);
      dq.setFromAxisAngle({ x: 0, y: 1, z: 0 } as never, rng.normal() * sigma * 6);
      q.premultiply(dq);
      return {
        ...o,
        p: [o.p[0] + rng.normal() * sigma, o.p[1], o.p[2] + rng.normal() * sigma] as Vec3,
        r: [q.x, q.y, q.z, q.w],
      };
    }),
  };
}

export function perturbPhysics(rng: Rng, spread: number): PhysicsPerturbation {
  return {
    friction: 1 + rng.range(-spread, spread),
    restitution: 1 + rng.range(-spread * 1.2, spread * 1.2),
    mass: 1 + rng.range(-spread * 0.4, spread * 0.4),
  };
}

export interface EvaluateArgs {
  perceived: SceneState;
  q: number[];
  from: ToolPose;
  objectId: string;
  targetXZ: [number, number];
  samples: number;
  /** Pose jitter applied to rollout samples, metres (1σ). */
  sigma: number;
  seed: number;
  onProgress?: (done: number, total: number) => void;
}

export interface Evaluation {
  candidates: Candidate[];
  target: Vec3;
  containerId: string | null;
  rollouts: number;
  ms: number;
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export async function evaluateCandidates(args: EvaluateArgs): Promise<Evaluation> {
  const t0 = performance.now();
  const object = args.perceived.objects.find((o) => o.id === args.objectId)!;
  // Query the supporting surface under the target in the perceived scene.
  const probe = new SimWorld(args.perceived, args.q, args.from.grip);
  const surface = probe.surfaceHeight(args.targetXZ[0], args.targetXZ[1], args.objectId);
  probe.dispose();
  const target: Vec3 = [args.targetXZ[0], surface, args.targetXZ[1]];
  const containerId = containerAt(args.perceived, target, args.objectId);

  const total = STRATEGIES.length * (args.samples + 1);
  let done = 0;
  const candidates: Candidate[] = [];
  for (const strategy of STRATEGIES) {
    const plan = planPickPlace({ from: args.from, object, target, strategy });
    const nominal = runRollout(args.perceived, args.q, plan, NOMINAL_PHYSICS, true, containerId);
    args.onProgress?.(++done, total);
    await tick();
    // Same seed for every strategy: candidates face identical sampled worlds.
    const rng = new Rng(args.seed);
    const samples: Outcome[] = [];
    for (let i = 0; i < args.samples; i++) {
      const state = perturbState(args.perceived, rng, Math.max(args.sigma, 0.0015));
      const res = runRollout(state, args.q, plan, perturbPhysics(rng, 0.25), false, containerId);
      samples.push(res.outcome);
      args.onProgress?.(++done, total);
      if (i % 2 === 1) await tick();
    }
    const all = samples.length ? samples : [nominal.outcome];
    const { score, parts } = scoreCandidate(all, plan.duration);
    const placed = all.filter((o) => Number.isFinite(o.placeError));
    candidates.push({
      id: strategy.id,
      strategy,
      plan,
      nominal: nominal.outcome,
      frames: nominal.frames,
      samples,
      successCount: samples.filter((o) => o.success).length,
      meanPlaceError: placed.reduce((a, o) => a + o.placeError, 0) / Math.max(1, placed.length),
      maxDisturbance: Math.max(...all.map((o) => o.disturbance)),
      meanImpact: all.reduce((a, o) => a + o.impact, 0) / all.length,
      score,
      parts,
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  return { candidates, target, containerId, rollouts: total, ms: performance.now() - t0 };
}
