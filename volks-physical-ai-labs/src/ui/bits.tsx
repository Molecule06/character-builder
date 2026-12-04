import type { ReactNode } from 'react';

/**
 * Provenance tags. Every number in the interface carries one of these so it
 * is always clear where it came from.
 */
export const PROVENANCE = {
  physics: { short: 'PHYS', name: 'Physics simulation', text: 'Computed by the rigid-body solver (Rapier): contacts, friction, bouncing, settling.' },
  scripted: { short: 'SCRIPT', name: 'Scripted behaviour', text: 'Hand-authored: waypoint motion plans, analytic inverse kinematics, the grasp attachment rule.' },
  heuristic: { short: 'HEUR', name: 'Heuristic', text: 'A hand-written formula over rollout statistics. Not learned, not a probability.' },
  truth: { short: 'STATE', name: 'Simulator state', text: 'Read directly from the simulator, with synthetic Gaussian noise added. No camera or detector.' },
} as const;

export type Prov = keyof typeof PROVENANCE;

export function Tag({ k }: { k: Prov }) {
  const p = PROVENANCE[k];
  return (
    <span className={`tag tag-${k}`} title={`${p.name} — ${p.text}`}>
      {p.short}
    </span>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="label">{children}</div>;
}

export const mm = (m: number) => (Number.isFinite(m) ? `${(m * 1000).toFixed(m < 0.0995 ? 1 : 0)} mm` : '—');
export const sec = (s: number) => `${s.toFixed(1)} s`;

export const PHASE_LABEL: Record<string, string> = {
  approach: 'Approach',
  descend: 'Descend',
  grasp: 'Grasp',
  lift: 'Lift',
  transfer: 'Transfer',
  lower: 'Lower',
  release: 'Release',
  retreat: 'Retreat',
  home: 'Return',
  settle: 'Settle',
  idle: 'Idle',
};
