/**
 * Motion planning: scripted pick-and-place plans expressed as Cartesian tool
 * waypoints. A "strategy" only changes a handful of parameters (transfer
 * height, speed, release height); there is no search or learned policy here.
 */
import { ARM, HOME, angleDelta, ik, tcpOf } from './kinematics';
import { SPECS } from './objects';
import type { ObjectState, Phase, Plan, Segment, ToolPose, Vec3 } from './types';
import { yawOf, type SimWorld } from './world';

export interface Strategy {
  id: string;
  name: string;
  summary: string;
  /** TCP height during transfer; 'low' lifts the object only just clear. */
  transfer: number | 'low';
  /** Extra sine bump on top of the transfer height. */
  arc: number;
  /** Transfer speed, m/s. */
  speed: number;
  /** Gap between the object and the target surface at release. */
  releaseGap: number;
}

export const STRATEGIES: Strategy[] = [
  {
    id: 'arc',
    name: 'High-clearance arc',
    summary: 'Lift well above the scene, slow transfer, release just above the surface.',
    transfer: 0.27,
    arc: 0.05,
    speed: 0.32,
    releaseGap: 0.006,
  },
  {
    id: 'direct',
    name: 'Direct low transfer',
    summary: 'Shortest path: lift a few centimetres and move straight to the target.',
    transfer: 'low',
    arc: 0,
    speed: 0.48,
    releaseGap: 0.006,
  },
  {
    id: 'drop',
    name: 'Fast arc, early release',
    summary: 'Quick arc and let go from height to save the final descent.',
    transfer: 0.24,
    arc: 0.03,
    speed: 0.6,
    releaseGap: 0.11,
  },
];

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dur = (a: Vec3, b: Vec3, speed: number, min = 0.4) => Math.max(min, dist(a, b) / speed);

function finalize(from: ToolPose, segments: Segment[], objectId: string | null, target: Vec3 | null): Plan {
  let reachable = true;
  for (const s of segments) if (!ik(s.to.p, s.to.yaw).reachable) reachable = false;
  return { from, segments, objectId, target, reachable, duration: segments.reduce((a, s) => a + s.duration, 0) };
}

/** Finger closing-axis yaw for grasping an object at its perceived pose. */
export function graspYaw(obj: ObjectState): number {
  const g = SPECS[obj.kind].grasp!;
  if (g.yaw === 'free') return Math.atan2(obj.p[0] - ARM.base[0], obj.p[2] - ARM.base[2]);
  const a = yawOf(obj.r);
  return g.yaw === 'aligned' ? a : a + Math.PI / 2;
}

export interface PickPlaceArgs {
  from: ToolPose;
  object: ObjectState;
  /** Target point on the supporting surface: [x, surfaceY, z]. */
  target: Vec3;
  strategy: Strategy;
}

export function planPickPlace({ from, object, target, strategy }: PickPlaceArgs): Plan {
  const spec = SPECS[object.kind];
  const g = spec.grasp!;
  const surface = object.p[1] - spec.restHeight;
  const graspY = surface + g.tcpHeight;
  const releaseY = target[1] + g.tcpHeight + strategy.releaseGap;
  const yaw = from.yaw + angleDelta(from.yaw, graspYaw(object), Math.PI);
  const open = Math.min(ARM.gripMax, g.width + 0.03);
  const closed = g.width + 0.004;
  const transferY = Math.max(strategy.transfer === 'low' ? graspY + 0.055 : strategy.transfer, releaseY);
  const pose = (x: number, y: number, z: number, grip: number): ToolPose => ({ p: [x, y, z], yaw, grip });

  const above = pose(object.p[0], Math.max(graspY + 0.12, 0.2), object.p[2], open);
  const at = pose(object.p[0], graspY, object.p[2], open);
  const closedAt = pose(object.p[0], graspY, object.p[2], closed);
  const lifted = pose(object.p[0], transferY, object.p[2], closed);
  const over = pose(target[0], transferY, target[2], closed);
  const down = pose(target[0], releaseY, target[2], closed);
  const opened = pose(target[0], releaseY, target[2], open);
  const up = pose(target[0], Math.max(releaseY + 0.12, 0.22), target[2], open);

  const seg: Segment[] = [
    { phase: 'approach', to: above, duration: dur(from.p, above.p, 0.45, 0.6) },
    { phase: 'descend', to: at, duration: dur(above.p, at.p, 0.2) },
    { phase: 'grasp', to: closedAt, duration: 0.45, action: 'grasp' },
    { phase: 'lift', to: lifted, duration: dur(at.p, lifted.p, strategy.speed * 0.7) },
    { phase: 'transfer', to: over, duration: dur(lifted.p, over.p, strategy.speed), arc: strategy.arc },
  ];
  if (transferY - releaseY > 0.002) seg.push({ phase: 'lower', to: down, duration: dur(over.p, down.p, strategy.speed * 0.55) });
  seg.push(
    { phase: 'release', to: opened, duration: 0.35, action: 'release' },
    { phase: 'retreat', to: up, duration: dur(opened.p, up.p, 0.3) },
    { phase: 'home', to: { ...HOME, yaw }, duration: dur(up.p, HOME.p, 0.45, 0.6) },
  );
  return finalize(from, seg, object.id, target);
}

/** Safe-stop plan used when a human aborts mid-execution. */
export function planAbort(sim: SimWorld, from: ToolPose): Plan {
  const seg: Segment[] = [];
  let cur = from;
  if (sim.heldId) {
    const spec = sim.kinds.get(sim.heldId)!;
    const held = sim.pose(sim.heldId);
    const surface = sim.surfaceHeight(held.p[0], held.p[2], sim.heldId);
    const y = Math.min(from.p[1], surface + spec.grasp!.tcpHeight + 0.006);
    const down: ToolPose = { ...from, p: [from.p[0], y, from.p[2]] };
    seg.push({ phase: 'lower', to: down, duration: dur(from.p, down.p, 0.2) });
    const open: ToolPose = { ...down, grip: Math.min(ARM.gripMax, spec.grasp!.width + 0.03) };
    seg.push({ phase: 'release', to: open, duration: 0.35, action: 'release' });
    cur = open;
  }
  const up: ToolPose = { ...cur, p: [cur.p[0], Math.max(cur.p[1] + 0.1, 0.24), cur.p[2]] };
  seg.push({ phase: 'retreat', to: up, duration: dur(cur.p, up.p, 0.3) });
  seg.push({ phase: 'home', to: { ...HOME, yaw: cur.yaw, grip: cur.grip }, duration: dur(up.p, HOME.p, 0.4, 0.6) });
  return finalize(from, seg, null, null);
}

export interface PlanSample {
  pose: ToolPose;
  index: number;
  phase: Phase;
  done: boolean;
}

const smooth = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);

export function samplePlan(plan: Plan, t: number): PlanSample {
  let prev = plan.from;
  let acc = 0;
  for (let i = 0; i < plan.segments.length; i++) {
    const s = plan.segments[i];
    if (t < acc + s.duration || i === plan.segments.length - 1) {
      const raw = Math.min(1, Math.max(0, (t - acc) / s.duration));
      const u = smooth(raw);
      const p: Vec3 = [
        prev.p[0] + (s.to.p[0] - prev.p[0]) * u,
        prev.p[1] + (s.to.p[1] - prev.p[1]) * u + (s.arc ? Math.sin(Math.PI * u) * s.arc : 0),
        prev.p[2] + (s.to.p[2] - prev.p[2]) * u,
      ];
      return {
        pose: { p, yaw: prev.yaw + (s.to.yaw - prev.yaw) * u, grip: prev.grip + (s.to.grip - prev.grip) * u },
        index: i,
        phase: s.phase,
        done: t >= plan.duration,
      };
    }
    acc += s.duration;
    prev = s.to;
  }
  return { pose: prev, index: plan.segments.length - 1, phase: 'home', done: true };
}

/** Time at which each segment starts — for timeline markers. */
export function segmentStarts(plan: Plan): { t: number; phase: Phase }[] {
  let acc = 0;
  return plan.segments.map((s) => {
    const m = { t: acc, phase: s.phase };
    acc += s.duration;
    return m;
  });
}

export interface RunnerEvent {
  t: number;
  type: 'grasp-ok' | 'grasp-failed' | 'release';
  detail: string;
}

/**
 * Advances a plan against a SimWorld. Used unchanged by the rendered
 * execution and by predictive rollouts.
 */
export class PlanRunner {
  t = 0;
  index = -1;
  phase: Phase = 'approach';
  done = false;
  graspOk = false;
  pose: ToolPose;
  events: RunnerEvent[] = [];
  /** Peak speed of the released object shortly after release. */
  impact = 0;
  private watch: { id: string; left: number } | null = null;
  private roll: number;

  constructor(readonly sim: SimWorld, readonly plan: Plan) {
    this.pose = plan.from;
    this.roll = sim.q[4] ?? 0;
  }

  step(dt: number) {
    if (this.done) {
      this.advance(dt);
      return;
    }
    this.t += dt;
    const s = samplePlan(this.plan, this.t);
    if (s.index !== this.index) {
      // Segments completed since the last step fire their end-actions.
      for (let i = Math.max(0, this.index); i < s.index; i++) this.onEnd(this.plan.segments[i]);
      this.index = s.index;
      if (this.plan.segments[s.index].action === 'release') this.doRelease(dt);
    }
    this.phase = s.phase;
    this.pose = s.pose;
    const sol = ik(s.pose.p, s.pose.yaw, this.roll);
    this.roll = sol.q[4];
    this.sim.setArm(sol.q, s.pose.grip);
    this.advance(dt);
    if (s.done) {
      this.onEnd(this.plan.segments[this.plan.segments.length - 1]);
      this.done = true;
    }
  }

  private advance(dt: number) {
    this.sim.step(dt);
    if (!this.watch) return;
    this.impact = Math.max(this.impact, this.sim.speed(this.watch.id));
    if ((this.watch.left -= dt) <= 0) this.watch = null;
  }

  private onEnd(seg: Segment) {
    if (seg.action !== 'grasp' || !this.plan.objectId) return;
    const res = this.sim.tryGrasp(this.plan.objectId);
    this.graspOk = res.ok;
    this.events.push({ t: this.t, type: res.ok ? 'grasp-ok' : 'grasp-failed', detail: res.reason });
  }

  private doRelease(dt: number) {
    if (!this.sim.heldId) return;
    this.watch = { id: this.sim.heldId, left: 0.5 };
    this.sim.release(dt);
    this.events.push({ t: this.t, type: 'release', detail: 'attachment released' });
  }
}

export { tcpOf };
