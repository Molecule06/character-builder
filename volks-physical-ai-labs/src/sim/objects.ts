/**
 * Object catalogue: nominal physical parameters, collision shapes and grasp
 * geometry for every prop. Render meshes live in `scene/Props.tsx` and are
 * built to the same dimensions.
 */
import type { ObjectKind } from './types';

export type Shape =
  | { type: 'box'; half: [number, number, number]; at?: [number, number, number]; rotY?: number; rotZ?: number }
  | { type: 'cylinder'; halfHeight: number; radius: number; at?: [number, number, number] }
  | { type: 'ball'; radius: number; at?: [number, number, number] };

export interface ObjectSpec {
  kind: ObjectKind;
  label: string;
  /** Height of the body origin above the surface it rests on. */
  restHeight: number;
  /** Axis-aligned half extents of the object in its own frame (for boxes/labels). */
  half: [number, number, number];
  mass: number;
  friction: number;
  restitution: number;
  angularDamping: number;
  shapes: Shape[];
  grasp: null | {
    /** Extent along the finger closing axis. */
    width: number;
    /** TCP height above the resting surface when grasping. */
    tcpHeight: number;
    /** How the closing axis is chosen relative to the object's yaw. */
    yaw: 'free' | 'aligned' | 'perpendicular';
  };
  /** Round objects are allowed to end up in any orientation. */
  ignoreTilt?: boolean;
  /** Radius inside which a placed object counts as contained. */
  containerRadius?: number;
}

function bowlShapes(): Shape[] {
  const shapes: Shape[] = [{ type: 'cylinder', halfHeight: 0.006, radius: 0.05, at: [0, -0.024, 0] }];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 0.072;
    shapes.push({
      type: 'box',
      half: [0.005, 0.031, 0.019],
      at: [Math.cos(a) * r, 0, -Math.sin(a) * r],
      rotY: a,
      rotZ: -0.62,
    });
  }
  return shapes;
}

export const SPECS: Record<ObjectKind, ObjectSpec> = {
  mug: {
    kind: 'mug',
    label: 'ceramic mug',
    restHeight: 0.045,
    half: [0.04, 0.045, 0.04],
    mass: 0.32,
    friction: 0.7,
    restitution: 0.08,
    angularDamping: 0.4,
    shapes: [
      { type: 'cylinder', halfHeight: 0.045, radius: 0.04 },
      { type: 'box', half: [0.014, 0.026, 0.006], at: [0.052, 0, 0] },
    ],
    grasp: { width: 0.08, tcpHeight: 0.058, yaw: 'perpendicular' },
  },
  bowl: {
    kind: 'bowl',
    label: 'wooden bowl',
    restHeight: 0.03,
    half: [0.095, 0.03, 0.095],
    mass: 0.42,
    friction: 0.8,
    restitution: 0.05,
    angularDamping: 0.6,
    shapes: bowlShapes(),
    grasp: null,
    containerRadius: 0.06,
  },
  apple: {
    kind: 'apple',
    label: 'apple',
    restHeight: 0.035,
    half: [0.035, 0.035, 0.035],
    mass: 0.17,
    friction: 0.6,
    restitution: 0.3,
    angularDamping: 1.6,
    shapes: [{ type: 'ball', radius: 0.035 }],
    grasp: { width: 0.07, tcpHeight: 0.036, yaw: 'free' },
    ignoreTilt: true,
  },
  block: {
    kind: 'block',
    label: 'wood block',
    restHeight: 0.025,
    half: [0.025, 0.025, 0.025],
    mass: 0.09,
    friction: 0.75,
    restitution: 0.12,
    angularDamping: 0.3,
    shapes: [{ type: 'box', half: [0.025, 0.025, 0.025] }],
    grasp: { width: 0.05, tcpHeight: 0.03, yaw: 'aligned' },
  },
  can: {
    kind: 'can',
    label: 'aluminium can',
    restHeight: 0.061,
    half: [0.033, 0.061, 0.033],
    mass: 0.36,
    friction: 0.55,
    restitution: 0.1,
    angularDamping: 0.35,
    shapes: [{ type: 'cylinder', halfHeight: 0.061, radius: 0.033 }],
    grasp: { width: 0.066, tcpHeight: 0.086, yaw: 'free' },
  },
  tray: {
    kind: 'tray',
    label: 'serving tray',
    restHeight: 0.006,
    half: [0.2, 0.014, 0.14],
    mass: 1.4,
    friction: 0.85,
    restitution: 0.03,
    angularDamping: 0.8,
    shapes: [
      { type: 'box', half: [0.2, 0.006, 0.14] },
      { type: 'box', half: [0.2, 0.01, 0.006], at: [0, 0.012, 0.134] },
      { type: 'box', half: [0.2, 0.01, 0.006], at: [0, 0.012, -0.134] },
      { type: 'box', half: [0.006, 0.01, 0.128], at: [0.194, 0.012, 0] },
      { type: 'box', half: [0.006, 0.01, 0.128], at: [-0.194, 0.012, 0] },
    ],
    grasp: null,
  },
};

export const TABLE = { halfX: 0.72, halfZ: 0.46, thickness: 0.04 };
