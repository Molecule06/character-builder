/**
 * In-scene annotations: target marker, candidate trajectories, the animated
 * preview of the selected rollout, sampled end states and the selection box.
 * Everything drawn here visualises simulation data, never decoration.
 */
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BoxGeometry, EdgesGeometry, type Group, type LineSegments, type Mesh } from 'three';
import { engine } from '../sim/engine';
import { ARM } from '../sim/kinematics';
import { SPECS } from '../sim/objects';
import type { Candidate } from '../sim/rollout';
import type { Vec3 } from '../sim/types';
import { useStore } from '../state/store';
import { PropMesh } from './Props';
import { TARGET_ID, beginDrag } from './SceneObjects';

export const COLORS = { predicted: '#6fe3c8', muted: '#8a9197', warn: '#f0b367', fail: '#ee7b6b', target: '#f4efe6' };

function TargetMarker() {
  const ref = useRef<Group>(null);
  const target = useStore((s) => s.target);
  const taskId = useStore((s) => s.taskId);
  const y = useRef(0);
  useFrame(({ clock }) => {
    if (!ref.current || !engine.sim) return;
    if (engine.playbackT === null) y.current = engine.sim.surfaceHeight(target[0], target[1], taskId);
    ref.current.position.set(target[0], y.current + 0.0015, target[1]);
    ref.current.children[1].scale.setScalar(1 + 0.06 * Math.sin(clock.elapsedTime * 2.2));
  });
  return (
    <group ref={ref}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} onPointerDown={(e) => beginDrag(TARGET_ID, e, [target[0], 0, target[1]])}>
        <circleGeometry args={[0.06, 32]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.043, 0.0455, 64]} />
        <meshBasicMaterial color={COLORS.target} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.0035, 0.006, 24]} />
        <meshBasicMaterial color={COLORS.target} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, (i * Math.PI) / 2]} position={[Math.cos((i * Math.PI) / 2) * 0.056, 0, -Math.sin((i * Math.PI) / 2) * 0.056]}>
          <planeGeometry args={[0.014, 0.0016]} />
          <meshBasicMaterial color={COLORS.target} transparent opacity={0.7} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function SelectionBox() {
  const ref = useRef<LineSegments>(null);
  const taskId = useStore((s) => s.taskId);
  const kind = useStore((s) => s.scenario.objects.find((o) => o.id === s.taskId)?.kind);
  const geo = useMemo(() => {
    if (!kind) return null;
    const h = SPECS[kind].half;
    return new EdgesGeometry(new BoxGeometry(h[0] * 2 + 0.012, h[1] * 2 + 0.012, h[2] * 2 + 0.012));
  }, [kind]);
  useFrame(() => {
    const o = engine.view.objects.find((x) => x.id === taskId);
    if (!o || !ref.current) return;
    ref.current.position.set(...o.p);
    ref.current.quaternion.set(...o.r);
  });
  if (!geo) return null;
  return (
    <lineSegments ref={ref} geometry={geo}>
      <lineBasicMaterial color={COLORS.predicted} transparent opacity={0.75} />
    </lineSegments>
  );
}

function ReachRing() {
  const dragging = useStore((s) => s.dragging);
  if (!dragging) return null;
  return (
    <mesh position={[ARM.base[0], 0.001, ARM.base[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[ARM.maxReach - 0.102, ARM.maxReach - 0.1, 96]} />
      <meshBasicMaterial color={COLORS.muted} transparent opacity={0.5} depthWrite={false} />
    </mesh>
  );
}

function Path({ cand, active }: { cand: Candidate; active: boolean }) {
  const tcp = useMemo(() => cand.frames.filter((f) => f.phase !== 'settle').map((f) => f.tcp), [cand]);
  const ok = cand.nominal.success;
  return (
    <Line
      points={tcp}
      color={active ? (ok ? COLORS.predicted : COLORS.warn) : COLORS.muted}
      lineWidth={active ? 2.2 : 1}
      transparent
      opacity={active ? 0.95 : 0.32}
      dashed={!active}
      dashSize={0.012}
      gapSize={0.01}
      depthTest={false}
    />
  );
}

/** Loops the selected candidate's nominal rollout as a translucent ghost. */
function RolloutPreview({ cand, objIndex, kind }: { cand: Candidate; objIndex: number; kind: Parameters<typeof PropMesh>[0]['kind'] }) {
  const ghost = useRef<Group>(null);
  const dot = useRef<Mesh>(null);
  const t0 = useRef<number | null>(null);
  const last = cand.frames[cand.frames.length - 1];
  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime;
    const span = last.t + 1.2;
    const t = ((clock.elapsedTime - t0.current) * 1.5) % span;
    let i = Math.min(cand.frames.length - 1, Math.floor((t / last.t) * (cand.frames.length - 1)));
    if (t >= last.t) i = cand.frames.length - 1;
    const f = cand.frames[i];
    ghost.current?.position.set(...f.objects[objIndex].p);
    ghost.current?.quaternion.set(...f.objects[objIndex].r);
    dot.current?.position.set(...f.tcp);
  });
  return (
    <>
      <group ref={ghost}>
        <PropMesh kind={kind} ghost />
      </group>
      <mesh ref={dot}>
        <sphereGeometry args={[0.007, 16, 12]} />
        <meshBasicMaterial color={COLORS.predicted} depthTest={false} transparent opacity={0.95} />
      </mesh>
    </>
  );
}

function SampleDots({ cand }: { cand: Candidate }) {
  return (
    <>
      {cand.samples.map((o, i) =>
        o.finalPose && o.finalPose.p[1] > -0.1 ? (
          <mesh key={i} position={[o.finalPose.p[0], o.finalPose.p[1], o.finalPose.p[2]] as Vec3}>
            <sphereGeometry args={[0.0045, 10, 8]} />
            <meshBasicMaterial color={o.success ? COLORS.predicted : COLORS.warn} depthTest={false} transparent opacity={0.9} />
          </mesh>
        ) : null,
      )}
    </>
  );
}

/** After execution: where the approved rollout predicted the object would end. */
function PredictedEnd({ cand, kind }: { cand: Candidate; kind: Parameters<typeof PropMesh>[0]['kind'] }) {
  const pose = cand.nominal.finalPose;
  if (!pose) return null;
  return (
    <group position={pose.p} quaternion={pose.r}>
      <PropMesh kind={kind} ghost />
    </group>
  );
}

export function Overlays() {
  const stage = useStore((s) => s.stage);
  const evaluation = useStore((s) => s.evaluation);
  const selectedId = useStore((s) => s.selectedId);
  const hoverId = useStore((s) => s.hoverId);
  const approved = useStore((s) => s.approved);
  const showPaths = useStore((s) => s.showPaths);
  const showGhosts = useStore((s) => s.showGhosts);
  const scenario = useStore((s) => s.scenario);
  const taskId = useStore((s) => s.taskId);
  const objIndex = scenario.objects.findIndex((o) => o.id === taskId);
  const kind = scenario.objects[objIndex]?.kind;
  const focusId = hoverId ?? selectedId;
  const focus = evaluation?.candidates.find((c) => c.id === focusId);
  return (
    <>
      <TargetMarker />
      <ReachRing />
      {stage !== 'loading' && <SelectionBox />}
      {stage === 'awaiting' && evaluation && (
        <>
          {showPaths && evaluation.candidates.map((c) => <Path key={c.id} cand={c} active={c.id === focusId} />)}
          {showGhosts && focus && kind && <RolloutPreview key={focus.id} cand={focus} objIndex={objIndex} kind={kind} />}
          {showGhosts && focus && <SampleDots cand={focus} />}
        </>
      )}
      {(stage === 'executing' || stage === 'review') && approved && (
        <>
          {showPaths && <Path cand={approved} active />}
          {showGhosts && stage === 'review' && kind && <PredictedEnd cand={approved} kind={kind} />}
        </>
      )}
    </>
  );
}
