import { beforeAll, describe, expect, it } from 'vitest';
import { HOME, ik, tcpOf, fkTool } from '../src/sim/kinematics';
import { evaluateCandidates } from '../src/sim/rollout';
import { SCENARIOS, scenarioState } from '../src/sim/scenarios';
import { initPhysics, SimWorld } from '../src/sim/world';
import { sceneToUsda } from '../src/sim/export';

beforeAll(() => initPhysics());

describe('kinematics', () => {
  it('ik and fk agree across the workspace', () => {
    for (const p of [[-0.3, 0.05, 0.1], [0.4, 0.3, 0.05], [0.1, 0.12, 0.2], HOME.p] as [number, number, number][]) {
      for (const yaw of [0, 0.7, -1.2]) {
        const s = ik(p, yaw);
        expect(s.reachable).toBe(true);
        const t = tcpOf(s.q);
        expect(Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2])).toBeLessThan(1e-6);
        const e = fkTool(s.q).elements;
        // tool axis points straight down; closing axis has the requested yaw (mod pi)
        expect(e[5]).toBeCloseTo(-1, 6);
        const got = Math.atan2(-e[2], e[0]);
        expect(Math.abs(Math.sin(got - yaw))).toBeLessThan(1e-6);
      }
    }
  });
  it('flags unreachable targets', () => {
    expect(ik([-0.7, 0.05, 0.4], 0).reachable).toBe(false);
  });
});

describe('scenarios', () => {
  for (const sc of SCENARIOS) {
    it(`${sc.id}: scene rests and candidates differ`, async () => {
      const q = ik(HOME.p, HOME.yaw).q;
      const sim = new SimWorld(scenarioState(sc), q, HOME.grip);
      for (let i = 0; i < 120; i++) sim.step(1 / 120);
      const rested = sim.getState();
      const before = scenarioState(sc);
      for (const o of rested.objects) {
        const b = before.objects.find((x) => x.id === o.id)!;
        expect(Math.hypot(o.p[0] - b.p[0], o.p[1] - b.p[1], o.p[2] - b.p[2]), o.id).toBeLessThan(0.012);
      }
      sim.dispose();
      const ev = await evaluateCandidates({
        perceived: rested, q, from: HOME, objectId: sc.taskObject, targetXZ: sc.target, samples: 6, sigma: 0.002, seed: 1,
      });
      console.log(sc.id, `(${ev.ms.toFixed(0)} ms, container=${ev.containerId}, surface=${ev.target[1].toFixed(3)})`);
      for (const c of ev.candidates)
        console.log(
          `  ${c.id.padEnd(7)} score ${c.score.toFixed(1).padStart(6)} ok ${c.successCount}/6 nominal=${c.nominal.success} grasp=${c.nominal.graspOk} err=${(c.nominal.placeError * 1000).toFixed(0)}mm h=${(c.nominal.heightError * 1000).toFixed(0)}mm tilt=${c.nominal.tilt.toFixed(0)} dist=${(c.nominal.disturbance * 1000).toFixed(0)}mm(${c.nominal.disturbedId}) T=${c.plan.duration.toFixed(1)}s reach=${c.plan.reachable}`,
        );
      expect(ev.candidates.every((c) => c.plan.reachable)).toBe(true);
      expect(ev.candidates.some((c) => c.nominal.success)).toBe(true);
    }, 60000);
  }
});

describe('export', () => {
  it('writes a usda stage', () => {
    expect(sceneToUsda(scenarioState(SCENARIOS[0]))).toContain('def Xform "mug_01"');
  });
});
