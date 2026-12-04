/**
 * Shared simulation types.
 *
 * Conventions: metres, seconds, radians. World is Y-up, the table top is the
 * plane y = 0. Yaw angles follow three.js: a yaw of `a` maps +X to
 * (cos a, 0, -sin a).
 */

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // x, y, z, w

export type ObjectKind = 'mug' | 'bowl' | 'apple' | 'block' | 'can' | 'tray';

export interface ObjectState {
  id: string;
  kind: ObjectKind;
  p: Vec3;
  r: Quat;
}

export interface SceneState {
  objects: ObjectState[];
}

/** Multipliers applied on top of the nominal object parameters. */
export interface PhysicsPerturbation {
  friction: number;
  restitution: number;
  mass: number;
}

export const NOMINAL_PHYSICS: PhysicsPerturbation = { friction: 1, restitution: 1, mass: 1 };

/** Cartesian tool pose used by plans. */
export interface ToolPose {
  /** Tool centre point (between the fingertips). */
  p: Vec3;
  /** World yaw of the finger closing axis. */
  yaw: number;
  /** Finger opening (inner gap), metres. */
  grip: number;
}

export type Phase =
  | 'approach'
  | 'descend'
  | 'grasp'
  | 'lift'
  | 'transfer'
  | 'lower'
  | 'release'
  | 'retreat'
  | 'home';

export interface Segment {
  phase: Phase;
  to: ToolPose;
  duration: number;
  /** Extra height added at the middle of the segment (sine bump). */
  arc?: number;
  /** Event fired when the segment completes. */
  action?: 'grasp' | 'release';
}

export interface Plan {
  from: ToolPose;
  segments: Segment[];
  duration: number;
  /** Id of the object this plan tries to move (if any). */
  objectId: string | null;
  target: Vec3 | null;
  /** Any waypoint outside the arm's reachable workspace. */
  reachable: boolean;
}

export interface Frame {
  t: number;
  q: number[];
  grip: number;
  phase: Phase | 'settle' | 'idle';
  objects: { p: Vec3; r: Quat }[];
  tcp: Vec3;
}

/** Outcome metrics measured from a simulation run (rollout or execution). */
export interface Outcome {
  graspOk: boolean;
  /** Horizontal distance from the object's final position to the target. */
  placeError: number;
  /** Final height error versus the expected resting height at the target. */
  heightError: number;
  /** Tilt of the object's up axis from vertical, degrees. */
  tilt: number;
  /** Largest displacement of any other object, metres. */
  disturbance: number;
  disturbedId: string | null;
  /** Peak speed of the object in the half second after release, m/s. */
  impact: number;
  duration: number;
  success: boolean;
  finalPose: { p: Vec3; r: Quat } | null;
}
