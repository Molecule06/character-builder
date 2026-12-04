/** Props bound to the simulation, plus selection and drag-to-edit. */
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Plane, Raycaster, Vector2, Vector3, type Group } from 'three';
import { engine } from '../sim/engine';
import { SPECS } from '../sim/objects';
import type { ObjectKind } from '../sim/types';
import { canEdit, moveObject, selectTask, setTarget, useStore } from '../state/store';
import { PropMesh } from './Props';

export const TARGET_ID = '__target';

const drag = { id: null as string | null, moved: false, sx: 0, sy: 0, ox: 0, oz: 0, y: 0 };

export function beginDrag(id: string, e: ThreeEvent<PointerEvent>, at: [number, number, number]) {
  if (!canEdit() || useStore.getState().cinematic) return;
  e.stopPropagation();
  drag.id = id;
  drag.moved = false;
  drag.sx = e.nativeEvent.clientX;
  drag.sy = e.nativeEvent.clientY;
  drag.y = e.point.y;
  drag.ox = e.point.x - at[0];
  drag.oz = e.point.z - at[2];
  useStore.setState({ dragging: true });
}

/** Translates pointer movement into table-plane edits while a drag is active. */
export function DragController() {
  const { gl, camera } = useThree();
  useEffect(() => {
    const ray = new Raycaster();
    const plane = new Plane();
    const ndc = new Vector2();
    const hit = new Vector3();
    const el = gl.domElement;
    const move = (ev: PointerEvent) => {
      if (!drag.id) return;
      if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 5) return;
      drag.moved = true;
      const r = el.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      plane.set(new Vector3(0, 1, 0), -drag.y);
      if (!ray.ray.intersectPlane(plane, hit)) return;
      const x = hit.x - drag.ox;
      const z = hit.z - drag.oz;
      if (drag.id === TARGET_ID) setTarget(x, z);
      else moveObject(drag.id, x, z);
    };
    const up = () => {
      if (!drag.id) return;
      if (!drag.moved && drag.id !== TARGET_ID) selectTask(drag.id);
      drag.id = null;
      useStore.setState({ dragging: false });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [gl, camera]);
  return null;
}

function Prop({ id, kind }: { id: string; kind: ObjectKind }) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const o = engine.view.objects.find((x) => x.id === id);
    if (!o || !ref.current) return;
    ref.current.position.set(...o.p);
    ref.current.quaternion.set(...o.r);
  });
  const hover = (on: boolean) => {
    if (canEdit() && !useStore.getState().cinematic) document.body.style.cursor = on ? 'grab' : '';
  };
  return (
    <group
      ref={ref}
      onPointerDown={(e) => {
        const o = engine.view.objects.find((x) => x.id === id);
        if (o) beginDrag(id, e, o.p);
      }}
      onPointerOver={(e) => (e.stopPropagation(), hover(true))}
      onPointerOut={() => hover(false)}
    >
      <PropMesh kind={kind} />
    </group>
  );
}

export function SceneObjects() {
  const scenario = useStore((s) => s.scenario);
  return (
    <>
      {scenario.objects.map((o) => (
        <Prop key={scenario.id + o.id} id={o.id} kind={o.kind} />
      ))}
    </>
  );
}

export const labelOf = (kind: ObjectKind) => SPECS[kind].label;
