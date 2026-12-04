/** Render meshes for the props. Dimensions mirror `sim/objects.ts`. */
import { RoundedBox } from '@react-three/drei';
import { useMemo } from 'react';
import { LatheGeometry, Vector2, type Material } from 'three';
import type { ObjectKind } from '../sim/types';
import { mats } from './materials';

const lathe = (pts: [number, number][], seg = 56) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg);

function useGeo() {
  return useMemo(
    () => ({
      mug: lathe([
        [0, -0.045], [0.036, -0.045], [0.04, -0.041], [0.04, 0.042], [0.0385, 0.045], [0.0365, 0.043], [0.036, -0.036], [0.033, -0.039], [0, -0.039],
      ]),
      bowl: lathe([
        [0, -0.03], [0.046, -0.03], [0.058, -0.024], [0.078, 0.004], [0.094, 0.027], [0.0935, 0.03], [0.089, 0.029], [0.072, 0.003], [0.052, -0.016], [0.04, -0.018], [0, -0.018],
      ]),
      apple: lathe([
        [0, -0.031], [0.012, -0.0345], [0.024, -0.031], [0.033, -0.017], [0.0352, 0.002], [0.032, 0.019], [0.023, 0.03], [0.012, 0.033], [0.004, 0.0295], [0, 0.027],
      ], 40),
      can: lathe([
        [0, -0.058], [0.026, -0.058], [0.029, -0.061], [0.033, -0.055], [0.033, 0.05], [0.0275, 0.06], [0.0265, 0.061], [0.0255, 0.058], [0, 0.058],
      ], 48),
    }),
    [],
  );
}

export function PropMesh({ kind, ghost = false }: { kind: ObjectKind; ghost?: boolean }) {
  const g = useGeo();
  const m = mats();
  const pick = (mat: Material) => (ghost ? m.ghost : mat);
  const shadow = { castShadow: !ghost, receiveShadow: !ghost };
  switch (kind) {
    case 'mug':
      return (
        <group>
          <mesh geometry={g.mug} material={pick(m.ceramic)} {...shadow} />
          <mesh position={[0.039, 0, 0]} rotation={[0, 0, -Math.PI / 2]} material={pick(m.ceramic)} {...shadow}>
            <torusGeometry args={[0.024, 0.0058, 14, 36, Math.PI]} />
          </mesh>
        </group>
      );
    case 'bowl':
      return <mesh geometry={g.bowl} material={pick(m.bowl)} {...shadow} />;
    case 'apple':
      return (
        <group>
          <mesh geometry={g.apple} material={pick(m.apple)} {...shadow} />
          <mesh position={[0.002, 0.034, 0]} rotation={[0, 0, -0.25]} material={pick(m.stem)}>
            <cylinderGeometry args={[0.0012, 0.0018, 0.016, 6]} />
          </mesh>
        </group>
      );
    case 'block':
      return (
        <RoundedBox args={[0.05, 0.05, 0.05]} radius={0.004} smoothness={3} material={pick(m.block)} {...shadow} />
      );
    case 'can':
      return (
        <group>
          <mesh geometry={g.can} material={pick(m.can)} {...shadow} />
          <mesh material={pick(m.canBand)} position={[0, -0.004, 0]}>
            <cylinderGeometry args={[0.0333, 0.0333, 0.06, 48, 1, true]} />
          </mesh>
        </group>
      );
    case 'tray':
      return (
        <group>
          <RoundedBox args={[0.4, 0.012, 0.28]} radius={0.004} smoothness={3} material={pick(m.oak)} {...shadow} />
          {[0.134, -0.134].map((z) => (
            <RoundedBox key={z} args={[0.4, 0.02, 0.012]} radius={0.004} smoothness={3} position={[0, 0.012, z]} material={pick(m.oak)} {...shadow} />
          ))}
          {[0.194, -0.194].map((x) => (
            <RoundedBox key={x} args={[0.012, 0.02, 0.256]} radius={0.004} smoothness={3} position={[x, 0.012, 0]} material={pick(m.oak)} {...shadow} />
          ))}
        </group>
      );
  }
}
