/**
 * Articulated arm. The group hierarchy reproduces the joint chain in
 * `sim/kinematics.ts` exactly, so what is drawn is the forward kinematics of
 * the joint angles the simulation is using.
 */
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh } from 'three';
import { engine } from '../sim/engine';
import { ARM } from '../sim/kinematics';
import { mats } from './materials';

function Joint({ r, len }: { r: number; len: number }) {
  const m = mats();
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh material={m.joint} castShadow>
        <cylinderGeometry args={[r, r, len, 40]} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} material={m.steel} position={[0, (s * len) / 2, 0]}>
          <cylinderGeometry args={[r * 0.62, r * 0.62, 0.006, 32]} />
        </mesh>
      ))}
    </group>
  );
}

function Link({ r, len }: { r: number; len: number }) {
  return (
    <mesh material={mats().shell} position={[0, len / 2, 0]} castShadow receiveShadow>
      <capsuleGeometry args={[r, len - r * 1.2, 10, 32]} />
    </mesh>
  );
}

export function RobotArm() {
  const m = mats();
  const j = [useRef<Group>(null), useRef<Group>(null), useRef<Group>(null), useRef<Group>(null), useRef<Group>(null)];
  const fingers = [useRef<Mesh>(null), useRef<Mesh>(null)];
  const led = useRef<Mesh>(null);

  useFrame(() => {
    const { q, grip, phase } = engine.view;
    if (!j[0].current) return;
    j[0].current.rotation.y = q[0];
    j[1].current!.rotation.x = q[1];
    j[2].current!.rotation.x = q[2];
    j[3].current!.rotation.x = q[3];
    j[4].current!.rotation.y = q[4];
    const off = grip / 2 + 0.006;
    fingers[0].current!.position.x = off;
    fingers[1].current!.position.x = -off;
    const mat = led.current!.material as unknown as { emissiveIntensity: number };
    mat.emissiveIntensity = phase === 'idle' ? 0.6 : 2.2;
  });

  return (
    <group position={ARM.base}>
      <mesh material={m.joint} position={[0, 0.012, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.105, 0.115, 0.024, 56]} />
      </mesh>
      <mesh material={m.shell} position={[0, 0.07, 0]} castShadow>
        <cylinderGeometry args={[0.072, 0.082, 0.092, 56]} />
      </mesh>
      <mesh material={m.joint} position={[0, 0.119, 0]}>
        <cylinderGeometry args={[0.074, 0.074, 0.006, 56]} />
      </mesh>
      <group ref={j[0]}>
        <mesh material={m.shell} position={[0, 0.158, 0]} castShadow>
          <cylinderGeometry args={[0.066, 0.072, 0.072, 56]} />
        </mesh>
        <group position={[0, ARM.shoulderHeight, 0]} ref={j[1]}>
          <Joint r={0.062} len={0.17} />
          <Link r={0.046} len={ARM.upper} />
          <group position={[0, ARM.upper, 0]} ref={j[2]}>
            <Joint r={0.052} len={0.15} />
            <Link r={0.039} len={ARM.fore} />
            <group position={[0, ARM.fore, 0]} ref={j[3]}>
              <Joint r={0.042} len={0.12} />
              <mesh material={m.shell} position={[0, 0.04, 0]} castShadow>
                <cylinderGeometry args={[0.031, 0.036, 0.07, 40]} />
              </mesh>
              <group ref={j[4]}>
                <mesh material={m.joint} position={[0, 0.078, 0]} castShadow>
                  <cylinderGeometry args={[0.034, 0.034, 0.012, 40]} />
                </mesh>
                {/* palm: matches the kinematic palm collider */}
                <mesh material={m.joint} position={[0, ARM.tool - 0.075, 0]} castShadow>
                  <boxGeometry args={[0.14, 0.03, 0.044]} />
                </mesh>
                <mesh ref={led} position={[0, ARM.tool - 0.075, 0.0225]}>
                  <boxGeometry args={[0.03, 0.004, 0.001]} />
                  <meshStandardMaterial color="#0c1513" emissive="#6fe3c8" emissiveIntensity={0.6} />
                </mesh>
                {fingers.map((ref, i) => (
                  <mesh key={i} ref={ref} material={m.rubber} position={[0, ARM.tool - 0.02, 0]} castShadow>
                    <boxGeometry args={[0.012, 0.06, 0.022]} />
                  </mesh>
                ))}
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
