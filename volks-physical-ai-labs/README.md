# VOLKS Physical AI Labs

A portfolio of interactive Physical AI experiments. Each experiment ships three things: a live demo, a cinematic capture, and written technical notes.

## Experiment 01 — Predictive Robotics Studio

An interactive 3D study of one loop: a robot arm **observes** a tabletop, **proposes** several motion plans, **simulates each one forward** in physics, and waits for a **person to approve, override or reject** before it acts. Afterwards the prediction is compared with what happened.

![Studio — plans awaiting approval](docs/media/studio-approval.jpg)

### What it is, and what it is not

This build contains **no learned model**. There is no neural perception, no world model and no trained policy. It is a real-time physics simulation with scripted motion planning and a hand-written ranking heuristic, wrapped in an oversight interface. Every figure in the UI carries a provenance tag:

| Tag | Meaning |
|---|---|
| `PHYS` | Computed by the rigid-body solver (Rapier): contacts, friction, bouncing, settling |
| `SCRIPT` | Hand-authored: waypoint plans, analytic inverse kinematics, the grasp attachment rule |
| `HEUR` | A hand-written formula over rollout statistics. Not learned, not a probability |
| `STATE` | Read from the simulator with synthetic Gaussian noise. No camera, no detector |

"7/8 rollouts within tolerance" is a count of simulated outcomes. It is never presented as model confidence. The same explanation is in the app under **What is real?**

### Run it

Requires Node 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the printed URL (default `http://localhost:5173`).

```bash
npm test
```

```bash
npm run build
```

`npm run build` writes a static site to `dist/` that deploys to any static host (Vercel, Netlify, GitHub Pages) with no configuration. It works offline: fonts, textures and the physics engine are bundled.

### Using the studio

1. **Pick a scenario** (left panel): *Mug to tray*, *Apple into bowl*, *Stack the block*.
2. **Edit the scene**: drag any object or the white target ring in the 3D view; click an object to make it the task object; `↻` rotates it.
3. **Perceive scene & propose plans**: three strategies are planned and each is rolled out in physics, once nominally and N times with randomised pose and physical parameters.
4. **Inspect**: hover a plan to preview its simulated future (ghost object, trajectory, sampled end states).
5. **Decide**: approve the top-ranked plan, override with another, or reject them all. Nothing moves before this.
6. **Supervise**: pause, or *Stop & retract* to make the arm set the object down and return home.
7. **Review**: predicted versus observed, with a scrubbable recording on the timeline.

| Control | Action |
|---|---|
| Drag background / scroll | Orbit / zoom |
| `C` | Toggle cinematic mode |
| `H` | Hide all interface chrome |
| `R` | Reset the scenario |
| `S` | Stop a recording |
| `Esc` | Leave cinematic mode / close dialogs |

### Cinematic capture

Press `C`. The interface is replaced by a caption track, the camera follows a slow scripted move, and a director loop runs the whole pipeline hands-free across all scenarios. Auto-approval in this mode is labelled on screen.

- Choose **16:9**, **9:16** or **1:1** to size the stage for the target platform.
- **Record 3D view** saves the WebGL canvas as a clean plate at that aspect ratio.
- **Record with captions** captures the browser tab, so captions and perception labels are included.

Output is WebM (or MP4 where the browser offers it). See [docs/SOCIAL.md](docs/SOCIAL.md) for a shot list and post copy.

![Cinematic mode](docs/media/cinematic.jpg)

### Project layout

```
src/
  sim/        Simulation core. No React, no DOM — runs in Node for tests.
    kinematics.ts   5-joint arm: analytic IK and FK
    objects.ts      Prop catalogue: mass, friction, collision shapes, grasp geometry
    world.ts        SimWorld — a forkable Rapier world with the kinematic gripper
    planner.ts      Strategies, waypoint plans, PlanRunner
    rollout.ts      Predictive rollouts, outcome metrics, heuristic ranking
    engine.ts       The rendered "truth" world, execution, frame recording
    scenarios.ts    Scenario definitions
    export.ts       .usda scene export, ROS-style joint trajectory export
  state/      Workflow state machine and actions (zustand)
  scene/      React Three Fiber scene: arm, props, lighting, overlays, camera
  ui/         Panels, timeline, perception labels, cinematic mode
tests/        Kinematics and per-scenario simulation tests
docs/         Architecture, case study, social assets, learning roadmap
```

### Documentation

- [Architecture](docs/ARCHITECTURE.md) — how the simulation, prediction and oversight layers fit, and the path to Isaac Sim, OpenUSD and ROS 2
- [Case study](docs/CASE_STUDY.md) — the portfolio write-up
- [Social assets](docs/SOCIAL.md) — X and LinkedIn copy, shot list
- [Learning roadmap](docs/LEARNING_ROADMAP.md) — OpenUSD, Isaac Sim, Isaac Lab, ROS 2, world models, with source links

### Known limits

- Grasping is a rigid attachment gated by a geometric check; finger contact forces are not modelled.
- The arm is kinematic: it pushes objects, but nothing pushes back and it has no torque or speed limits.
- The arm always grasps top-down with a 5-joint chain. Arm links other than the gripper have no colliders.
- The `.usda` and joint-trajectory exports follow the documented formats but have not been loaded into Isaac Sim or ROS 2 from this project.
- Rendering was verified in headless Chromium with software WebGL; it has not been profiled on a discrete GPU.
