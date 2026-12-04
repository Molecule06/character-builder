/**
 * Engine — owns the rendered "truth" world, steps it at a fixed rate, runs
 * approved plans against it and records frames for timeline playback.
 *
 * The truth world is built with a small hidden physics perturbation (seeded
 * per scenario) and steps at 120 Hz, while predictive rollouts use nominal
 * parameters at 60 Hz. That gap is deliberate: it stands in for the
 * difference between a predictive model and reality, so "predicted vs
 * observed" compares two different simulations rather than a run with itself.
 */
import { Quaternion } from 'three';
import { HOME, fkTool, ik } from './kinematics';
import { PlanRunner, planAbort, type RunnerEvent } from './planner';
import { SETTLE_TIME, containerAt, measureOutcome, perturbPhysics } from './rollout';
import { Rng } from './rng';
import { scenarioState, type Scenario } from './scenarios';
import type { Frame, ObjectKind, Outcome, Plan, Quat, SceneState, ToolPose, Vec3 } from './types';
import { SimWorld } from './world';

export const TRUTH_DT = 1 / 120;
const RECORD_DT = 1 / 30;

export interface View {
  q: number[];
  grip: number;
  tcp: Vec3;
  phase: Frame['phase'];
  objects: { id: string; kind: ObjectKind; p: Vec3; r: Quat }[];
}

export interface ExecutionResult {
  outcome: Outcome;
  events: RunnerEvent[];
  aborted: boolean;
}

const qa = new Quaternion();
const qb = new Quaternion();

export class Engine {
  sim: SimWorld | null = null;
  scenario: Scenario | null = null;
  pose: ToolPose = HOME;
  view: View = { q: ik(HOME.p, HOME.yaw).q, grip: HOME.grip, tcp: HOME.p, phase: 'idle', objects: [] };
  frames: Frame[] = [];
  /** When set, the view shows the recording at this time instead of the live world. */
  playbackT: number | null = null;
  paused = false;
  private runner: PlanRunner | null = null;
  private plan: Plan | null = null;
  private initial: SceneState | null = null;
  private containerId: string | null = null;
  private aborted = false;
  private settle = 0;
  private acc = 0;
  private recT = 0;
  private recAcc = 0;
  private events: RunnerEvent[] = [];
  private impact = 0;
  private abortT = 0;
  onFinish: ((r: ExecutionResult) => void) | null = null;

  load(scenario: Scenario) {
    this.sim?.dispose();
    this.scenario = scenario;
    this.pose = HOME;
    const q = ik(HOME.p, HOME.yaw).q;
    // Hidden "reality gap": the truth world's parameters differ slightly from nominal.
    this.sim = new SimWorld(scenarioState(scenario), q, HOME.grip, perturbPhysics(new Rng(scenario.seed), 0.12));
    this.runner = null;
    this.plan = null;
    this.frames = [];
    this.playbackT = null;
    this.paused = false;
    this.acc = 0;
    this.refresh('idle');
  }

  get busy() {
    return this.runner !== null;
  }
  get duration() {
    return this.frames.length ? this.frames[this.frames.length - 1].t : 0;
  }
  get expectedDuration() {
    return this.plan ? this.plan.duration + SETTLE_TIME : 0;
  }

  start(plan: Plan, target: Vec3 | null) {
    if (!this.sim) return;
    this.plan = plan;
    this.runner = new PlanRunner(this.sim, plan);
    this.initial = this.sim.getState();
    this.containerId = plan.objectId && target ? containerAt(this.initial, target, plan.objectId) : null;
    this.aborted = false;
    this.settle = 0;
    this.frames = [];
    this.recT = 0;
    this.recAcc = RECORD_DT;
    this.events = [];
    this.impact = 0;
    this.playbackT = null;
    this.paused = false;
  }

  /** Human intervention: replace the running plan with a safe-stop plan. */
  abort() {
    if (!this.sim || !this.runner || this.aborted) return;
    this.events.push(...this.runner.events);
    this.impact = this.runner.impact;
    this.abortT = this.recT;
    this.aborted = true;
    this.paused = false;
    this.runner = new PlanRunner(this.sim, planAbort(this.sim, this.runner.pose));
    this.settle = 0;
  }

  tick(realDt: number) {
    const sim = this.sim;
    if (!sim) return;
    if (this.playbackT !== null) {
      this.showRecorded(this.playbackT);
      return;
    }
    if (this.paused) return;
    this.acc += Math.min(realDt, 0.05);
    while (this.acc >= TRUTH_DT) {
      this.acc -= TRUTH_DT;
      if (this.runner) {
        this.runner.step(TRUTH_DT);
        this.pose = this.runner.pose;
        if (this.runner.done) this.settle += TRUTH_DT;
        this.recT += TRUTH_DT;
        this.recAcc += TRUTH_DT;
        if (this.recAcc >= RECORD_DT) {
          this.recAcc -= RECORD_DT;
          this.frames.push(this.capture(this.recT, this.runner.done ? 'settle' : this.runner.phase));
        }
        if (this.settle >= SETTLE_TIME) this.finish();
      } else sim.step(TRUTH_DT);
    }
    this.refresh(this.runner ? (this.runner.done ? 'settle' : this.runner.phase) : 'idle');
  }

  private finish() {
    const sim = this.sim!;
    const runner = this.runner!;
    this.frames.push(this.capture(this.recT, 'settle'));
    const events = [...this.events, ...runner.events.map((e) => ({ ...e, t: e.t + (this.aborted ? this.abortT : 0) }))];
    const graspOk = events.some((e) => e.type === 'grasp-ok');
    const outcome = measureOutcome(this.initial!, sim.getState(), this.plan!, graspOk, this.recT - SETTLE_TIME, this.containerId, Math.max(this.impact, runner.impact));
    if (this.aborted) outcome.success = false;
    this.runner = null;
    this.onFinish?.({ outcome, events, aborted: this.aborted });
  }

  private capture(t: number, phase: Frame['phase']): Frame {
    const sim = this.sim!;
    const m = fkTool(sim.q);
    return {
      t,
      q: sim.q.slice(),
      grip: sim.grip,
      phase,
      objects: sim.ids.map((id) => sim.pose(id)),
      tcp: [m.elements[12], m.elements[13], m.elements[14]],
    };
  }

  private refresh(phase: Frame['phase']) {
    const sim = this.sim!;
    const f = this.capture(0, phase);
    this.view = {
      q: f.q,
      grip: f.grip,
      tcp: f.tcp,
      phase,
      objects: sim.ids.map((id, i) => ({ id, kind: sim.kinds.get(id)!.kind, ...f.objects[i] })),
    };
  }

  private showRecorded(t: number) {
    const fr = this.frames;
    if (!fr.length || !this.sim) return;
    let i = Math.min(fr.length - 1, Math.max(0, Math.floor(t / RECORD_DT)));
    while (i > 0 && fr[i].t > t) i--;
    const a = fr[i];
    const b = fr[Math.min(fr.length - 1, i + 1)];
    const u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    const mix = (x: number, y: number) => x + (y - x) * u;
    const sim = this.sim;
    this.view = {
      q: a.q.map((v, k) => mix(v, b.q[k])),
      grip: mix(a.grip, b.grip),
      tcp: [mix(a.tcp[0], b.tcp[0]), mix(a.tcp[1], b.tcp[1]), mix(a.tcp[2], b.tcp[2])],
      phase: a.phase,
      objects: sim.ids.map((id, k) => {
        const pa = a.objects[k];
        const pb = b.objects[k];
        qa.set(...pa.r).slerp(qb.set(...pb.r), u);
        return {
          id,
          kind: sim.kinds.get(id)!.kind,
          p: [mix(pa.p[0], pb.p[0]), mix(pa.p[1], pb.p[1]), mix(pa.p[2], pb.p[2])] as Vec3,
          r: [qa.x, qa.y, qa.z, qa.w] as Quat,
        };
      }),
    };
  }

  /** Scene editing: move an object across its supporting surface. */
  moveObject(id: string, x: number, z: number) {
    const sim = this.sim;
    if (!sim || this.busy) return;
    const spec = sim.kinds.get(id);
    if (!spec) return;
    const y = sim.surfaceHeight(x, z, id) + spec.restHeight + 0.002;
    const cur = sim.pose(id);
    sim.teleport(id, [x, y, z], cur.r);
  }

  rotateObject(id: string, delta: number) {
    const sim = this.sim;
    if (!sim || this.busy) return;
    const cur = sim.pose(id);
    qa.set(...cur.r).premultiply(qb.setFromAxisAngle({ x: 0, y: 1, z: 0 } as never, delta));
    sim.teleport(id, cur.p, [qa.x, qa.y, qa.z, qa.w]);
  }

  state(): SceneState {
    return this.sim ? this.sim.getState() : { objects: [] };
  }
}

export const engine = new Engine();
