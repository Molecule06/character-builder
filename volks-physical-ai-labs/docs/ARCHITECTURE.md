# Architecture — Predictive Robotics Studio

## 1. Design goals

1. **The 3D simulation is the product.** Interface elements annotate it; they never replace it.
2. **One code path for prediction and execution.** A predicted future is produced by running the same plan runner against a copy of the scene, not by a separate animation.
3. **Provenance is part of the data model.** Every number shown is attributable to physics, a script, a heuristic or raw simulator state.
4. **The simulation core is portable.** `src/sim` has no dependency on React or the DOM, so its interfaces can be re-implemented against Isaac Sim later.

## 2. Layers

```
┌──────────────────────────────────────────────────────────────────┐
│ ui/        panels · timeline · perception labels · cinematic     │
├──────────────────────────────────────────────────────────────────┤
│ scene/     R3F canvas: arm, props, lighting, overlays, camera    │
├──────────────────────────────────────────────────────────────────┤
│ state/     workflow state machine + actions (zustand)            │
├──────────────────────────────────────────────────────────────────┤
│ sim/       engine ── planner ── rollout ── world ── kinematics   │
│            (pure TypeScript + Rapier WASM, runs headless)        │
└──────────────────────────────────────────────────────────────────┘
```

Data flows down as commands (`approve`, `moveObject`) and up as read-only views. The renderer reads `engine.view` inside `useFrame`; React state changes only at workflow transitions, so the 60 fps path does not re-render components.

## 3. Simulation core

### 3.1 Kinematics (`kinematics.ts`)

A 5-revolute-joint chain (base yaw, shoulder, elbow, wrist pitch, tool roll) with link lengths close to a UR5-class arm. The tool is constrained to point straight down, which gives a closed-form inverse solution: a yaw, a two-link planar problem, and a wrist angle that cancels the pitch. Tool roll is kept continuous by exploiting the gripper's half-turn symmetry. Forward kinematics is the same matrix chain the renderer's group hierarchy reproduces. Tests assert `fk(ik(p)) = p` to 1 µm across the workspace.

### 3.2 World (`world.ts`)

`SimWorld` wraps one Rapier world: a fixed table, dynamic props built from compound primitive colliders, and three kinematic bodies (palm and two fingers) driven by FK each step.

- **Physics-based:** every prop interaction — contact, friction, restitution, toppling, rolling, settling.
- **Scripted:** grasping. When the close segment ends, a geometric check tests that the object sits between the fingers and is upright; on success the object becomes kinematic and follows the tool. On release it becomes dynamic again with the tool's velocity.
- **Deliberate simplification:** gripper colliders are near-frictionless so objects cannot wedge against bodies that cannot be pushed back.

A `SimWorld` is cheap to construct from a `SceneState` (object ids, poses), which is what makes forking for rollouts practical.

### 3.3 Planning (`planner.ts`)

A plan is a list of Cartesian tool waypoints with durations, an optional arc height and grasp/release actions. Three strategies differ only in parameters:

| Strategy | Transfer height | Speed | Release gap |
|---|---|---|---|
| High-clearance arc | 27 cm + 5 cm arc | 0.32 m/s | 6 mm |
| Direct low transfer | grasp height + 5.5 cm | 0.48 m/s | 6 mm |
| Fast arc, early release | 24 cm + 3 cm arc | 0.60 m/s | 11 cm |

`PlanRunner` advances a plan against any `SimWorld`: sample the plan, solve IK, drive the gripper, step physics, fire grasp/release events. There is no search and no collision-aware planning; the consequences of a plan are discovered by simulating it.

### 3.4 Prediction (`rollout.ts`)

For each strategy:

1. Build the plan from the **perceived** scene (simulator state plus Gaussian pose noise).
2. Run one **nominal rollout** at 60 Hz and record frames for the preview.
3. Run **N randomised rollouts** (default 8): pose jitter, friction ±25 %, restitution ±30 %, mass ±10 %. All strategies face the same sampled worlds.
4. Measure each outcome: grasp check, placement error, height error, tilt, disturbance of other objects, post-release impact speed, duration.

An outcome is a success when it meets every tolerance (placement 35 mm or inside the container, height 15 mm, tilt 20°, disturbance 30 mm).

**Ranking heuristic** (hand-tuned, shown term by term in the UI):

```
score = 60 × success fraction
      − 25 × mean disturbance   (saturating at 5 cm)
      − 10 × mean placement err (saturating at 5 cm)
      − 20 × mean impact speed  (saturating at 2 m/s)
      −  1 × duration in seconds
```

Three strategies × seven rollouts took 0.2–0.8 s in the Node test run on one core. Raising N spends more compute on the same fixed planner, which is the demo's small analogue of inference-time scaling.

### 3.5 Execution and the reality gap (`engine.ts`)

The rendered world steps at 120 Hz and is built with a seeded offset in friction, restitution and mass (±12 %) that the predictor does not know. Predictions come from a 60 Hz nominal model of a noisily perceived scene. "Predicted vs observed" therefore compares two different simulations. This is a designed stand-in for model-versus-reality error, and is described as such in the interface.

The engine records frames at 30 Hz during execution for timeline playback, and replaces the running plan with a safe-stop plan (lower, release, retract) on human intervention.

## 4. Oversight workflow (`state/store.ts`)

```
idle → perceiving → proposing → awaiting → executing → review
  ▲                                │ reject                │
  └────────────────────────────────┴───── edit / reset ────┘
```

- The arm cannot start without `approve()`. In cinematic mode a director calls it with actor `auto`, and the decision log and caption say so.
- Approving a plan that is not ranked first is recorded as an override.
- Any scene edit invalidates existing predictions and returns to `idle`.

## 5. Rendering

React Three Fiber with drei. Lighting is a shadow-casting key light plus a procedural environment built from light formers, so there are no HDR downloads. Wood textures are generated on a canvas. Props are lathe and rounded-box geometry sized from the same catalogue as their colliders. Perception boxes are DOM elements positioned by projecting each object's oriented box every frame; trajectories, ghosts and sampled end states are in-scene geometry.

## 6. Path to Isaac Sim, OpenUSD and ROS 2

The seams are already in the code:

| Concept here | Interface | Later backend |
|---|---|---|
| Scene description | `SceneState`, `objects.ts` catalogue, `sceneToUsda()` | A USD stage with `UsdPhysics` schemas; assets as references |
| Forkable world | `SimWorld` (construct from state, `step`, `getState`) | Isaac Sim / Isaac Lab environments; parallel envs replace sequential rollouts |
| Plan execution | `PlanRunner`, `framesToJointTrajectory()` | `trajectory_msgs/JointTrajectory` to a ROS 2 controller; MoveIt or cuRobo for planning |
| Perception | `perceived = state + noise` | Rendered camera with a detector, or Replicator ground-truth annotators |
| Predictor | `evaluateCandidates()` | A learned world model scoring or generating futures |
| Oversight | workflow state machine | Unchanged — this is the part that transfers |

Suggested order:

1. **OpenUSD:** make USD the source of truth for scenes; load the exported stage in `usdview`, then Isaac Sim.
2. **Isaac Sim:** run the three scenarios with a real URDF/USD arm; serve state to this front end over WebSocket, keeping the UI.
3. **Isaac Lab:** move rollouts to parallel GPU environments; replace the heuristic's inputs with the same metrics measured there.
4. **ROS 2:** publish plans as joint trajectories; bring in a motion planner.
5. **World models:** add a learned predictor as a second prediction source beside physics, tagged separately, and compare the two against observed outcomes.

None of these integrations exists yet. The exports have not been validated in the target tools.

## 7. Testing

`npm test` runs in Node: IK/FK consistency and reachability, and for every scenario that the scene rests where it was authored, all plans are reachable, and at least one strategy succeeds in its nominal rollout. The interface was exercised end to end in headless Chromium (propose, approve, override, intervene, review, cinematic, 390 px mobile).
