/** Canvas, lighting, set dressing, camera and the per-frame simulation tick. */
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import { engine } from '../sim/engine';
import { SPECS, TABLE } from '../sim/objects';
import { useStore, type CameraPreset } from '../state/store';
import { mats } from './materials';
import { Overlays } from './Overlays';
import { boxEls } from './overlayRefs';
import { RobotArm } from './RobotArm';
import { DragController, SceneObjects } from './SceneObjects';

const LOOK = new Vector3(0.06, 0.17, -0.04);
const PRESETS: Record<CameraPreset, [number, number, number]> = {
  hero: [-0.86, 0.66, 1.62],
  front: [0.06, 0.55, 2.0],
  top: [0.06, 2.2, 0.1],
  side: [1.85, 0.6, 0.55],
  close: [-0.5, 0.34, 0.95],
};

function SimTick() {
  useFrame((_, dt) => engine.tick(dt), -10);
  return null;
}

function CameraRig() {
  const controls = useRef<OrbitImpl>(null);
  const { camera, size } = useThree();
  const preset = useStore((s) => s.camera);
  const cinematic = useStore((s) => s.cinematic);
  const dragging = useStore((s) => s.dragging);
  const goal = useRef<Vector3 | null>(new Vector3(...PRESETS.hero));
  const focus = useRef(LOOK.clone());
  const t0 = useRef(0);
  const tmp = useRef(new Vector3());

  // Narrow viewports need more distance to keep the whole workspace in frame.
  const fit = size.width / size.height < 0.8 ? 1.9 : size.width / size.height < 1.25 ? 1.35 : 1;

  useEffect(() => {
    goal.current = new Vector3(...PRESETS[preset.preset]).sub(LOOK).multiplyScalar(fit).add(LOOK);
  }, [preset, fit]);

  useFrame(({ clock }, dt) => {
    const c = controls.current;
    if (cinematic) {
      if (!t0.current) t0.current = clock.elapsedTime;
      const t = clock.elapsedTime - t0.current;
      const v = engine.view;
      const task = v.objects.find((o) => o.id === useStore.getState().taskId);
      const f = tmp.current.set(...v.tcp);
      if (task) f.lerp(new Vector3(...task.p), 0.5);
      f.y = Math.min(f.y, 0.22);
      focus.current.lerp(f, 1 - Math.exp(-dt * 1.2));
      const a = -0.5 + Math.sin(t * 0.11) * 0.95;
      const r = (1.3 + Math.sin(t * 0.07 + 1) * 0.28) * fit;
      const h = 0.36 + Math.sin(t * 0.09 + 2) * 0.12;
      const want = new Vector3(focus.current.x * 0.5 + Math.sin(a) * r, h, focus.current.z * 0.5 + Math.cos(a) * r);
      camera.position.lerp(want, 1 - Math.exp(-dt * 1.5));
      camera.lookAt(focus.current);
      c?.target.copy(focus.current);
      return;
    }
    t0.current = 0;
    if (goal.current && c) {
      camera.position.lerp(goal.current, 1 - Math.exp(-dt * 4));
      c.target.lerp(LOOK, 1 - Math.exp(-dt * 4));
      if (camera.position.distanceTo(goal.current) < 0.004) goal.current = null;
      c.update();
    }
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={!cinematic && !dragging}
      enableDamping
      dampingFactor={0.08}
      target={LOOK}
      minDistance={0.35}
      maxDistance={3.4}
      maxPolarAngle={Math.PI * 0.495}
      onStart={() => (goal.current = null)}
    />
  );
}

/** Projects each object's oriented box to the screen and positions its DOM label. */
function PerceptionDriver() {
  const { camera, size } = useThree();
  const v = useRef(new Vector3());
  const n = useRef(0);
  useFrame(() => {
    const s = useStore.getState();
    const visible = s.showBoxes && s.perceived !== null && !s.dragging;
    const writeText = n.current++ % 6 === 0;
    for (const o of engine.view.objects) {
      const el = boxEls.get(o.id);
      if (!el) continue;
      if (!visible) {
        el.root.style.opacity = '0';
        continue;
      }
      const h = SPECS[o.kind].half;
      const off = s.offsets[o.id] ?? [0, 0];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
      for (let i = 0; i < 8; i++) {
        v.current.set(i & 1 ? h[0] : -h[0], i & 2 ? h[1] : -h[1], i & 4 ? h[2] : -h[2]);
        v.current.applyQuaternion({ x: o.r[0], y: o.r[1], z: o.r[2], w: o.r[3] } as never);
        v.current.set(v.current.x + o.p[0] + off[0], v.current.y + o.p[1], v.current.z + o.p[2] + off[1]).project(camera);
        if (v.current.z > 1) behind = true;
        const sx = (v.current.x * 0.5 + 0.5) * size.width;
        const sy = (-v.current.y * 0.5 + 0.5) * size.height;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      if (behind || o.p[1] < -0.2) {
        el.root.style.opacity = '0';
        continue;
      }
      el.root.style.opacity = '1';
      el.root.style.transform = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px)`;
      el.root.style.width = `${(x1 - x0).toFixed(1)}px`;
      el.root.style.height = `${(y1 - y0).toFixed(1)}px`;
      if (writeText) {
        const c = (m: number) => (m * 100).toFixed(1);
        el.coord.textContent = `x ${c(o.p[0] + off[0])}  y ${c(o.p[1])}  z ${c(o.p[2] + off[1])} cm`;
      }
    }
  });
  return null;
}

function Set() {
  const m = mats();
  return (
    <>
      <mesh position={[0, -TABLE.thickness / 2, 0]} material={m.table} receiveShadow castShadow>
        <boxGeometry args={[TABLE.halfX * 2, TABLE.thickness, TABLE.halfZ * 2]} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (TABLE.halfX - 0.07), -0.42, sz * (TABLE.halfZ - 0.07)]} material={m.joint}>
            <boxGeometry args={[0.05, 0.76, 0.05]} />
          </mesh>
        )),
      )}
      <mesh position={[0, -0.8, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#17191b" roughness={0.9} />
      </mesh>
    </>
  );
}

export function Stage() {
  return (
    <Canvas
      shadows="soft"
      dpr={[1, 2]}
      camera={{ fov: 34, near: 0.05, far: 30, position: [-1.1, 0.9, 2.1] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#0d0e10']} />
      <fog attach="fog" args={['#0d0e10', 2.6, 7.5]} />
      <ambientLight intensity={0.12} />
      <directionalLight
        position={[-1.3, 2.3, 1.2]}
        intensity={2.6}
        color="#ffe9cf"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.01}
        shadow-radius={5}
        shadow-camera-left={-1.1}
        shadow-camera-right={1.1}
        shadow-camera-top={1.1}
        shadow-camera-bottom={-1.1}
        shadow-camera-near={0.5}
        shadow-camera-far={6}
      />
      <spotLight position={[1.6, 1.2, -1.4]} intensity={9} angle={0.6} penumbra={1} color="#9fd8ff" />
      <Environment resolution={256} frames={1}>
        <color attach="background" args={['#0a0b0c']} />
        <Lightformer form="rect" intensity={5} color="#ffe2bd" position={[-3, 3.5, 2.5]} scale={[4, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.6} color="#bfe0ff" position={[4, 2, -3]} scale={[3, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#ffffff" position={[0, 5, 0]} scale={[6, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.5} color="#ffd0a0" position={[0, 0.6, 5]} scale={[8, 1.5, 1]} target={[0, 0, 0]} />
      </Environment>
      <SimTick />
      <Set />
      <RobotArm />
      <SceneObjects />
      <Overlays />
      <DragController />
      <PerceptionDriver />
      <CameraRig />
    </Canvas>
  );
}
