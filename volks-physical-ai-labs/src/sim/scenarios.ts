import { SPECS } from './objects';
import type { ObjectKind, ObjectState, SceneState } from './types';

export interface Scenario {
  id: string;
  name: string;
  brief: string;
  objects: { id: string; kind: ObjectKind; x: number; z: number; yaw?: number; on?: number }[];
  taskObject: string;
  target: [number, number];
  seed: number;
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'mug-to-tray',
    name: 'Mug to tray',
    brief: 'Move the mug onto the tray. A can stands on the straight-line path.',
    objects: [
      { id: 'tray_01', kind: 'tray', x: 0.3, z: 0.06 },
      { id: 'bowl_01', kind: 'bowl', x: 0.38, z: 0.07, on: 0.012 },
      { id: 'apple_01', kind: 'apple', x: 0.38, z: 0.07, on: 0.026 },
      { id: 'mug_01', kind: 'mug', x: -0.25, z: 0.07, yaw: -0.5 },
      { id: 'can_01', kind: 'can', x: -0.03, z: 0.065 },
    ],
    taskObject: 'mug_01',
    target: [0.2, 0.06],
    seed: 11,
  },
  {
    id: 'apple-to-bowl',
    name: 'Apple into bowl',
    brief: 'Place the apple in the bowl. Release height decides whether it stays there.',
    objects: [
      { id: 'bowl_01', kind: 'bowl', x: 0.27, z: 0.08 },
      { id: 'apple_01', kind: 'apple', x: -0.2, z: 0.1 },
      { id: 'mug_01', kind: 'mug', x: 0.02, z: 0.21, yaw: 2.2 },
      { id: 'block_01', kind: 'block', x: -0.3, z: -0.08, yaw: 0.4 },
    ],
    taskObject: 'apple_01',
    target: [0.27, 0.08],
    seed: 23,
  },
  {
    id: 'stack-block',
    name: 'Stack the block',
    brief: 'Stack one block on another. Small pose errors and early releases matter here.',
    objects: [
      { id: 'block_01', kind: 'block', x: -0.2, z: 0.12, yaw: 0.3 },
      { id: 'block_02', kind: 'block', x: 0.24, z: 0.1, yaw: -0.2 },
      { id: 'can_01', kind: 'can', x: 0.03, z: 0.11 },
      { id: 'apple_01', kind: 'apple', x: 0.36, z: -0.05 },
    ],
    taskObject: 'block_01',
    target: [0.24, 0.1],
    seed: 37,
  },
];

export function scenarioState(s: Scenario): SceneState {
  const objects: ObjectState[] = s.objects.map((o) => {
    const h = (o.yaw ?? 0) / 2;
    return { id: o.id, kind: o.kind, p: [o.x, (o.on ?? 0) + SPECS[o.kind].restHeight, o.z], r: [0, Math.sin(h), 0, Math.cos(h)] };
  });
  return { objects };
}
