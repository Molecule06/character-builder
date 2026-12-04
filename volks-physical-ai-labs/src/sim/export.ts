/**
 * Interchange helpers — the seams toward OpenUSD / Isaac Sim / ROS 2.
 *
 * These write plain text in the target formats' documented shapes. They have
 * not been validated against Isaac Sim or a ROS 2 runtime from this project;
 * treat them as a starting point for the Isaac Sim port, not a tested bridge.
 */
import { SPECS, TABLE } from './objects';
import type { Frame, SceneState } from './types';

export const JOINT_NAMES = ['base_yaw', 'shoulder_pitch', 'elbow_pitch', 'wrist_pitch', 'tool_roll'];

/** Scene as a minimal .usda stage (Y-up, metres) with primitive stand-ins. */
export function sceneToUsda(state: SceneState): string {
  const f = (n: number) => Number(n.toFixed(5));
  const prims = state.objects.map((o) => {
    const s = SPECS[o.kind];
    const [x, y, z, w] = o.r;
    const geom =
      s.shapes[0].type === 'ball'
        ? `def Sphere "geom" { double radius = ${s.half[0]} }`
        : o.kind === 'block' || o.kind === 'tray'
          ? `def Cube "geom" { double size = 1\n            float3 xformOp:scale = (${s.half[0] * 2}, ${s.half[1] * 2}, ${s.half[2] * 2})\n            uniform token[] xformOpOrder = ["xformOp:scale"] }`
          : `def Cylinder "geom" { uniform token axis = "Y"\n            double radius = ${s.half[0]}\n            double height = ${s.half[1] * 2} }`;
    return `    def Xform "${o.id}" (
        prepend apiSchemas = ["PhysicsRigidBodyAPI", "PhysicsMassAPI"]
        customData = { string volks:kind = "${o.kind}" }
    )
    {
        float physics:mass = ${s.mass}
        double3 xformOp:translate = (${f(o.p[0])}, ${f(o.p[1])}, ${f(o.p[2])})
        quatf xformOp:orient = (${f(w)}, ${f(x)}, ${f(y)}, ${f(z)})
        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:orient"]
        ${geom}
    }`;
  });
  return `#usda 1.0
(
    defaultPrim = "World"
    metersPerUnit = 1
    upAxis = "Y"
    doc = "Exported from Predictive Robotics Studio (VOLKS Physical AI Labs). Primitive stand-ins, not the render meshes."
)

def Xform "World"
{
    def Cube "Table" (prepend apiSchemas = ["PhysicsCollisionAPI"])
    {
        double size = 1
        double3 xformOp:translate = (0, ${-TABLE.thickness / 2}, 0)
        float3 xformOp:scale = (${TABLE.halfX * 2}, ${TABLE.thickness}, ${TABLE.halfZ * 2})
        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:scale"]
    }
${prims.join('\n')}
}
`;
}

/** Recorded execution in the shape of a ROS 2 trajectory_msgs/JointTrajectory. */
export function framesToJointTrajectory(frames: Frame[]) {
  return {
    header: { frame_id: 'base_link' },
    joint_names: [...JOINT_NAMES, 'gripper_opening'],
    points: frames.map((fr) => ({
      positions: [...fr.q, fr.grip].map((v) => Number(v.toFixed(5))),
      time_from_start: { sec: Math.floor(fr.t), nanosec: Math.round((fr.t % 1) * 1e9) },
    })),
  };
}

export function download(name: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
