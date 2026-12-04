/**
 * Arm model: 5 revolute joints + parallel gripper, solved analytically.
 *
 *   q[0] base yaw      (about world Y)
 *   q[1] shoulder pitch (about local X)
 *   q[2] elbow pitch    (about local X)
 *   q[3] wrist pitch    (about local X)
 *   q[4] tool roll      (about the tool axis)
 *
 * The tool always points straight down, which makes the inverse kinematics
 * closed-form: a yaw, a two-link planar problem, and a wrist that cancels
 * the pitch. This is a real kinematic solution, not an animation rig, but it
 * is deliberately simpler than a 6/7-DOF industrial arm.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { ToolPose, Vec3 } from './types';

export const ARM = {
  base: [0.12, 0, -0.34] as Vec3,
  shoulderHeight: 0.2,
  upper: 0.425,
  fore: 0.392,
  tool: 0.17,
  gripMax: 0.11,
  minReach: 0.2,
  maxReach: 0.74,
};

export const HOME: ToolPose = {
  p: [ARM.base[0] - 0.06, 0.3, ARM.base[2] + 0.44],
  yaw: 0,
  grip: 0.09,
};

export interface IkResult {
  q: number[];
  reachable: boolean;
}

const wrapPi = (a: number) => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};

/**
 * Inverse kinematics for a tool-down pose.
 * `prevRoll` keeps the tool roll continuous: the gripper is symmetric under a
 * half turn, so of the equivalent solutions we take the one nearest to it.
 */
export function ik(p: Vec3, yaw: number, prevRoll = 0): IkResult {
  const dx = p[0] - ARM.base[0];
  const dz = p[2] - ARM.base[2];
  const q1 = Math.atan2(dx, dz);
  const r = Math.hypot(dx, dz);
  // Wrist point sits one tool length above the TCP.
  const wy = p[1] + ARM.tool - ARM.shoulderHeight;
  let d = Math.hypot(r, wy);
  let reachable = r >= ARM.minReach - 1e-6;
  const max = ARM.upper + ARM.fore - 0.01;
  if (d > max) {
    d = max;
    reachable = false;
  }
  const c3 = (d * d - ARM.upper ** 2 - ARM.fore ** 2) / (2 * ARM.upper * ARM.fore);
  const q3 = Math.acos(Math.min(1, Math.max(-1, c3)));
  const q2 = Math.atan2(r, wy) - Math.atan2(ARM.fore * Math.sin(q3), ARM.upper + ARM.fore * Math.cos(q3));
  const q4 = Math.PI - q2 - q3;
  // Tool-down: world yaw of the closing axis = q1 - q5.
  let q5 = wrapPi(q1 - yaw);
  while (q5 - prevRoll > Math.PI / 2) q5 -= Math.PI;
  while (q5 - prevRoll < -Math.PI / 2) q5 += Math.PI;
  return { q: [q1, q2, q3, q4, q5], reachable };
}

const _m = new Matrix4();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const _q = new Quaternion();

function mul(out: Matrix4, axis: Vector3, angle: number, ty: number) {
  _m.makeRotationAxis(axis, angle);
  out.multiply(_m);
  if (ty) out.multiply(_m.makeTranslation(0, ty, 0));
}

/**
 * Forward kinematics. Returns the tool frame at the TCP: +Y points from the
 * wrist toward the fingertips, +X is the finger closing axis.
 */
export function fkTool(q: number[], out = new Matrix4()): Matrix4 {
  out.makeTranslation(ARM.base[0], ARM.base[1], ARM.base[2]);
  mul(out, Y, q[0], ARM.shoulderHeight);
  mul(out, X, q[1], ARM.upper);
  mul(out, X, q[2], ARM.fore);
  mul(out, X, q[3], 0);
  mul(out, Y, q[4], ARM.tool);
  return out;
}

export function tcpOf(q: number[]): Vec3 {
  const m = fkTool(q);
  return [m.elements[12], m.elements[13], m.elements[14]];
}

export function decompose(m: Matrix4): { p: Vec3; r: [number, number, number, number] } {
  const p = new Vector3();
  const s = new Vector3();
  m.decompose(p, _q, s);
  return { p: [p.x, p.y, p.z], r: [_q.x, _q.y, _q.z, _q.w] };
}

/** Shortest signed difference between two angles, modulo `period`. */
export function angleDelta(from: number, to: number, period = 2 * Math.PI): number {
  let d = (to - from) % period;
  if (d > period / 2) d -= period;
  if (d < -period / 2) d += period;
  return d;
}
