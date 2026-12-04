/**
 * SimWorld — one self-contained rigid-body world (Rapier) holding the table,
 * the props and the gripper. The same class backs both the "truth" world that
 * is rendered and the throw-away worlds used for predictive rollouts, so a
 * rollout runs exactly the code path an execution runs.
 *
 * What is physics and what is not:
 *  - Props are dynamic rigid bodies: contacts, friction, bouncing, toppling
 *    and settling are all solved by Rapier.
 *  - The gripper is a set of kinematic colliders driven by forward kinematics.
 *    It pushes things physically but nothing pushes back on the arm.
 *  - Grasping is a rigid attachment that engages only when a geometric check
 *    passes. It is NOT friction/contact-force grasping.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { ARM, fkTool } from './kinematics';
import { SPECS, TABLE, type ObjectSpec, type Shape } from './objects';
import { NOMINAL_PHYSICS, type ObjectState, type PhysicsPerturbation, type Quat, type SceneState, type Vec3 } from './types';

let ready: Promise<void> | null = null;
export function initPhysics(): Promise<void> {
  if (!ready) ready = RAPIER.init();
  return ready;
}

const FINGER_HALF: Vec3 = [0.006, 0.03, 0.011];
const PALM_HALF: Vec3 = [0.07, 0.015, 0.022];

function shapeVolume(s: Shape): number {
  if (s.type === 'box') return 8 * s.half[0] * s.half[1] * s.half[2];
  if (s.type === 'cylinder') return Math.PI * s.radius * s.radius * 2 * s.halfHeight;
  return (4 / 3) * Math.PI * s.radius ** 3;
}

const _e = new Euler();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _T = new Matrix4();
const _M = new Matrix4();

export interface GraspCheck {
  ok: boolean;
  reason: string;
}

export class SimWorld {
  readonly world: RAPIER.World;
  readonly ids: string[] = [];
  readonly kinds = new Map<string, ObjectSpec>();
  private bodies = new Map<string, RAPIER.RigidBody>();
  private palm: RAPIER.RigidBody;
  private fingers: [RAPIER.RigidBody, RAPIER.RigidBody];
  q: number[];
  grip: number;
  time = 0;
  heldId: string | null = null;
  private heldRel = new Matrix4();
  private heldPrev: Vec3 | null = null;

  constructor(state: SceneState, q: number[], grip: number, perturb: PhysicsPerturbation = NOMINAL_PHYSICS) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.q = q.slice();
    this.grip = grip;

    const table = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -TABLE.thickness / 2, 0));
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(TABLE.halfX, TABLE.thickness / 2, TABLE.halfZ).setFriction(0.8).setRestitution(0.1),
      table,
    );
    // Catch plane well below the table so objects knocked off come to rest.
    const floor = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.8, 0));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(4, 0.02, 4).setFriction(1), floor);
    // Arm pedestal.
    const ped = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(ARM.base[0], 0.09, ARM.base[2]));
    this.world.createCollider(RAPIER.ColliderDesc.cylinder(0.09, 0.075), ped);

    for (const o of state.objects) this.addObject(o, perturb);

    const kin = () => this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.palm = kin();
    // The gripper is deliberately slippery: grasping is an attachment, not friction, and
    // low friction stops objects wedging against colliders that cannot be pushed back.
    const slick = (d: RAPIER.ColliderDesc) => d.setFriction(0.02).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    this.world.createCollider(slick(RAPIER.ColliderDesc.cuboid(...PALM_HALF)), this.palm);
    this.fingers = [kin(), kin()];
    for (const f of this.fingers) this.world.createCollider(slick(RAPIER.ColliderDesc.cuboid(...FINGER_HALF)), f);
    this.driveGripper(true);
    // Populate the query structures so raycasts work before the first real step.
    this.world.timestep = 1e-5;
    this.world.step();
  }

  private addObject(o: ObjectState, perturb: PhysicsPerturbation) {
    const spec = SPECS[o.kind];
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(o.p[0], o.p[1], o.p[2])
        .setRotation({ x: o.r[0], y: o.r[1], z: o.r[2], w: o.r[3] })
        .setAngularDamping(spec.angularDamping)
        .setLinearDamping(0.05)
        .setCcdEnabled(true),
    );
    const volume = spec.shapes.reduce((a, s) => a + shapeVolume(s), 0);
    const density = (spec.mass * perturb.mass) / volume;
    for (const s of spec.shapes) {
      let desc: RAPIER.ColliderDesc;
      if (s.type === 'box') {
        desc = RAPIER.ColliderDesc.cuboid(...s.half);
        _q.setFromEuler(_e.set(0, s.rotY ?? 0, s.rotZ ?? 0, 'YZX'));
        desc.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
      } else if (s.type === 'cylinder') desc = RAPIER.ColliderDesc.cylinder(s.halfHeight, s.radius);
      else desc = RAPIER.ColliderDesc.ball(s.radius);
      if (s.at) desc.setTranslation(...s.at);
      desc
        .setDensity(density)
        .setFriction(spec.friction * perturb.friction)
        .setRestitution(Math.min(0.9, spec.restitution * perturb.restitution));
      this.world.createCollider(desc, body);
    }
    this.ids.push(o.id);
    this.kinds.set(o.id, spec);
    this.bodies.set(o.id, body);
  }

  /** Tool frame (at the TCP) for the current joint state. */
  toolMatrix(out = new Matrix4()): Matrix4 {
    return fkTool(this.q, out);
  }

  private driveGripper(teleport = false) {
    this.toolMatrix(_T);
    const place = (body: RAPIER.RigidBody, x: number, y: number) => {
      _M.makeTranslation(x, y, 0).premultiply(_T).decompose(_p, _q, _s);
      if (teleport) {
        body.setTranslation(_p, false);
        body.setRotation(_q, false);
      } else {
        body.setNextKinematicTranslation(_p);
        body.setNextKinematicRotation(_q);
      }
    };
    place(this.palm, 0, -0.075);
    const off = this.grip / 2 + FINGER_HALF[0];
    place(this.fingers[0], off, -0.02);
    place(this.fingers[1], -off, -0.02);
    if (this.heldId) {
      const body = this.bodies.get(this.heldId)!;
      _M.multiplyMatrices(_T, this.heldRel).decompose(_p, _q, _s);
      body.setNextKinematicTranslation(_p);
      body.setNextKinematicRotation(_q);
    }
  }

  setArm(q: number[], grip: number) {
    this.q = q;
    this.grip = grip;
  }

  step(dt: number) {
    if (this.heldId) {
      const t = this.bodies.get(this.heldId)!.translation();
      this.heldPrev = [t.x, t.y, t.z];
    }
    this.driveGripper();
    this.world.timestep = dt;
    this.world.step();
    this.time += dt;
  }

  /**
   * Geometric grasp check: the object must sit between the closed fingers,
   * roughly upright. On success the object is rigidly attached to the tool.
   */
  tryGrasp(id: string): GraspCheck {
    const body = this.bodies.get(id);
    const spec = this.kinds.get(id);
    if (!body || !spec?.grasp) return { ok: false, reason: 'object is not graspable' };
    const t = body.translation();
    const r = body.rotation();
    this.toolMatrix(_T);
    const obj = new Matrix4().compose(_p.set(t.x, t.y, t.z), _q.set(r.x, r.y, r.z, r.w), _s.set(1, 1, 1));
    const rel = new Matrix4().copy(_T).invert().multiply(obj);
    const lx = rel.elements[12];
    const ly = rel.elements[13];
    const lz = rel.elements[14];
    if (this.grip < spec.grasp.width - 0.002) return { ok: false, reason: 'fingers closed past the object' };
    if (Math.abs(lx) > 0.014) return { ok: false, reason: `off-centre along closing axis (${(lx * 1000).toFixed(0)} mm)` };
    if (Math.abs(lz) > 0.02) return { ok: false, reason: `off-centre across fingers (${(lz * 1000).toFixed(0)} mm)` };
    if (Math.abs(ly) > 0.045) return { ok: false, reason: 'object not at finger height' };
    if (!spec.ignoreTilt && tiltDeg([r.x, r.y, r.z, r.w]) > 20) return { ok: false, reason: 'object is not upright' };
    body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    this.heldId = id;
    this.heldRel.copy(rel);
    this.heldPrev = null;
    return { ok: true, reason: 'attached' };
  }

  release(dt: number) {
    if (!this.heldId) return;
    const body = this.bodies.get(this.heldId)!;
    const t = body.translation();
    body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    const v = this.heldPrev
      ? { x: (t.x - this.heldPrev[0]) / dt, y: (t.y - this.heldPrev[1]) / dt, z: (t.z - this.heldPrev[2]) / dt }
      : { x: 0, y: 0, z: 0 };
    body.setLinvel(v, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.heldId = null;
    this.heldPrev = null;
  }

  /** Height of the first surface below (x, z), ignoring one object. */
  surfaceHeight(x: number, z: number, ignoreId?: string | null): number {
    const ray = new RAPIER.Ray({ x, y: 0.7, z }, { x: 0, y: -1, z: 0 });
    const ignore = ignoreId ? this.bodies.get(ignoreId) : undefined;
    const hit = this.world.castRay(ray, 1.2, true, undefined, undefined, undefined, ignore, (c) => {
      const b = c.parent();
      return b !== this.palm && b !== this.fingers[0] && b !== this.fingers[1];
    });
    return hit ? 0.7 - hit.timeOfImpact : 0;
  }

  /** Move an object directly (scene editing). */
  teleport(id: string, p: Vec3, r?: Quat) {
    const body = this.bodies.get(id);
    if (!body) return;
    body.setTranslation({ x: p[0], y: p[1], z: p[2] }, true);
    if (r) body.setRotation({ x: r[0], y: r[1], z: r[2], w: r[3] }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  pose(id: string): { p: Vec3; r: Quat } {
    const b = this.bodies.get(id)!;
    const t = b.translation();
    const r = b.rotation();
    return { p: [t.x, t.y, t.z], r: [r.x, r.y, r.z, r.w] };
  }

  getState(): SceneState {
    return { objects: this.ids.map((id) => ({ id, kind: this.kinds.get(id)!.kind, ...this.pose(id) })) };
  }

  speed(id: string): number {
    const v = this.bodies.get(id)!.linvel();
    return Math.hypot(v.x, v.y, v.z);
  }

  /** Largest linear speed of any prop — used to detect "settled". */
  maxSpeed(): number {
    let m = 0;
    for (const b of this.bodies.values()) {
      const v = b.linvel();
      m = Math.max(m, Math.hypot(v.x, v.y, v.z));
    }
    return m;
  }

  dispose() {
    this.world.free();
  }
}

const _up = new Vector3();
export function tiltDeg(r: Quat): number {
  _up.set(0, 1, 0).applyQuaternion(_q.set(r[0], r[1], r[2], r[3]));
  return (Math.acos(Math.min(1, Math.max(-1, _up.y))) * 180) / Math.PI;
}

const _x = new Vector3();
/** World yaw of an object's local +X axis. */
export function yawOf(r: Quat): number {
  _x.set(1, 0, 0).applyQuaternion(_q.set(r[0], r[1], r[2], r[3]));
  return Math.atan2(-_x.z, _x.x);
}
