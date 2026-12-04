# Learning roadmap — from design engineering to Physical AI

Compiled 2026-12-04. The roadmap runs alongside the experiments: each stage ends with something added to this repository.

## How far to trust the links below

The environment this was researched in could reach GitHub but **not** nvidia.com, learn.nvidia.com, docs.nvidia.com, the Isaac Sim docs site, openusd.org or docs.ros.org. So:

- **Verified** — read directly from an official GitHub repository (docs source, README, licence or version file).
- **Unverified** — taken from a search-result summary of an official page that could not be opened. **Prices and exam logistics are all in this group. Confirm each on the linked page before paying or planning around it.**

## Your workstation

RTX 4080 Super (16 GB VRAM), 64 GB RAM.

- *Verified:* the Isaac Sim README lists **RTX 4080** as the minimum workstation GPU (recommended: RTX 5080 / RTX 5880 Ada), on Windows 11 or Ubuntu 22.04/24.04 with Python 3.12. The Isaac Lab install guide gives a planning floor of 32 GB RAM and 16 GB VRAM.
- *Unverified:* the docs requirements table reportedly lists 16 GB VRAM as minimum/good and 64 GB RAM as good/ideal.
- The "Super" variant is not named in anything that could be opened. Expect it to run Isaac Sim at the minimum tier; large scenes and many parallel Isaac Lab environments will be limited by 16 GB of VRAM.

Sources: [isaac-sim/IsaacSim](https://github.com/isaac-sim/IsaacSim), [isaac-sim/IsaacLab](https://github.com/isaac-sim/IsaacLab).

## Stages

### Stage 0 — Robotics fundamentals (in parallel, ongoing)

Coordinate frames and transforms, forward and inverse kinematics, joint versus Cartesian space, rigid-body dynamics, contact and friction, basic control.
**Repo outcome:** done in part — `src/sim/kinematics.ts` and its tests. Extend to a 6-joint arm with a numerical IK solver.

### Stage 1 — OpenUSD

Stages, layers, prims, properties, composition arcs (references, payloads, variants), asset structure, `UsdGeom` and `UsdPhysics`, the Python API.

| Resource | Cost | Status |
|---|---|---|
| [Learn OpenUSD](https://github.com/NVIDIA-Omniverse/LearnOpenUSD) — nine modules from "What Is OpenUSD?" to "Asset Modularity and Instancing"; states it prepares for both OpenUSD certifications | Free, Apache 2.0 | Verified |
| Published version: https://docs.nvidia.com/learn-openusd/latest/index.html | Free | Unverified (not opened) |
| DLI "Fundamentals of Working with OpenUSD": https://learn.nvidia.com/courses/course-detail?course_id=course-v1:DLI+S-OV-15+V1 | Not confirmed | Link verified in the repo; page not opened |
| [OpenUSD source and changelog](https://github.com/PixarAnimationStudios/OpenUSD) — latest release 26.08 (2026-07-20) | Free | Verified |
| openusd.org, aousd.org | — | Not opened |

**Repo outcome:** make USD the scene source of truth; validate `sceneToUsda()` in `usdview`; replace primitive stand-ins with referenced assets.

### Stage 2 — Isaac Sim

Importing robots (URDF/USD), articulations, physics scenes, cameras and sensors, the Python scripting API.

| Resource | Cost | Status |
|---|---|---|
| [Isaac Sim](https://github.com/isaac-sim/IsaacSim) — latest tag v6.2.0; source under Apache 2.0, with additional components under a separate NVIDIA licence | Free to download | Verified |
| Docs: https://docs.isaacsim.omniverse.nvidia.com/latest/index.html | — | Not opened |
| "Getting Started With Isaac Sim" (Physical AI learning hub): https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/ | Reported free, self-paced | Unverified |
| Licence FAQ (reported: free for internal R&D; redistribution needs NVIDIA AI Enterprise): https://docs.isaacsim.omniverse.nvidia.com/6.0.0/common/license-faq.html | — | Unverified, and for 6.0.0 |

**Repo outcome:** the three scenarios running in Isaac Sim with a production arm model, streaming state to this front end.

### Stage 3 — Isaac Lab

Environments, tasks, parallel simulation, domain randomisation, reinforcement and imitation learning workflows.

| Resource | Cost | Status |
|---|---|---|
| [Isaac Lab](https://github.com/isaac-sim/IsaacLab) — BSD-3-Clause; `main` reads 3.1.0, latest tag v3.0.0; targets Isaac Sim 6.2; installs the Newton physics backend by default | Free | Verified |
| Docs: https://isaac-sim.github.io/IsaacLab/main/ | — | Not opened |
| "Getting Started With Isaac Lab" via https://docs.nvidia.com/learning/physical-ai/index.html | Reported free | Unverified |

**Repo outcome:** rollouts as parallel environments; the randomisation in `rollout.ts` expressed as Isaac Lab domain randomisation.

### Stage 4 — ROS 2

Nodes, topics, services, actions, `tf2`, URDF, `ros2_control`, MoveIt.

| Fact | Status |
|---|---|
| Current LTS is **Lyrical Luth** (May 2026, supported to May 2031); Tier 1 on **Ubuntu 26.04** and Windows 11. Jazzy (to May 2029) and Humble (to May 2027) remain supported. Source: [ros2_documentation](https://github.com/ros2/ros2_documentation/blob/rolling/source/Releases.rst) | Verified |
| Isaac Sim's ROS 2 install page reportedly recommends Ubuntu 24.04 with **Jazzy** — check which distro your Isaac Sim version supports before installing | Unverified |
| [Isaac ROS](https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_common) — notes a 5.1.0 release (2026-11-16); supported distro not confirmed | Partly verified |

**Repo outcome:** publish approved plans as `trajectory_msgs/JointTrajectory`; drive the simulated arm through `ros2_control`.

### Stage 5 — Synthetic data

Replicator, annotators (boxes, segmentation, depth), randomisation for perception training.
No standalone course could be confirmed. A GTC 2026 lab on synthetic data with Cosmos is listed at https://www.nvidia.com/en-us/on-demand/session/gtc26-dlit81644/ (unverified).
**Repo outcome:** replace `state + noise` perception with rendered frames and ground-truth annotations; then a trained detector, tagged as a learned model.

### Stage 6 — World foundation models

| Resource | Status |
|---|---|
| [NVIDIA Cosmos](https://github.com/NVIDIA/Cosmos) — current generation is **Cosmos 3**, one family (Edge 4B, Nano 16B, Super 64B) with reasoning and generation in one model; licence OpenMDW-1.1. Earlier Predict/Transfer/Reason models are at [nvidia-cosmos](https://github.com/nvidia-cosmos) | Verified |
| [Isaac GR00T](https://github.com/NVIDIA/Isaac-GR00T) — N1.7, a vision-language-action model; Apache 2.0 code, NVIDIA Open Model License weights | Verified |
| "An Introduction to NVIDIA Cosmos for Physical AI" (reported about 2 hours, free) | Unverified |

Check VRAM requirements for each model against 16 GB before planning local inference.
**Repo outcome:** a learned predictor beside the physics one, compared against observed outcomes in the review step.

### Stage 7 — Spatial UX and human-robot interaction (ongoing)

Levels of autonomy, legibility and predictability of robot motion, intervention design, trust calibration, explanation of uncertainty. This is where your existing practice is strongest; every experiment in this repo is a study in it.

## Certifications

| Certification | Format | Stated preparation | Price | Exam page |
|---|---|---|---|---|
| NVIDIA-Certified Associate: OpenUSD Foundations and Workflows | 1 hour, 50–60 multiple choice (verified) | "No programming experience required" (verified) | $125 (unverified) | https://www.nvidia.com/en-us/learn/certification/openusd-foundations-workflows-associate/ |
| NVIDIA-Certified Professional: OpenUSD Development | 120 minutes, 60–70 questions (verified) | "Two to three years of OpenUSD and Python or C++ experience, or completion of NVIDIA's study guide materials" (verified) | $200 (unverified) | https://www.nvidia.com/en-us/learn/certification/openusd-development-professional/ |

Format and preparation text come from [`certification-paths.md`](https://github.com/NVIDIA-Omniverse/LearnOpenUSD/blob/main/docs/certification-paths.md) in the Learn OpenUSD repository, which also states that neither exam is a prerequisite for the other and says to "see each exam page for current pricing". Validity (reported as two years) and delivery (reported as online, proctored) are unverified.

**Physical AI / robotics certification:** none could be confirmed to exist. A search summary of an NVIDIA webinar page mentions new 2026 exams including "physical AI" without naming one. Check https://www.nvidia.com/en-us/learn/certification/ directly.

**Adjacent (all unverified):** Generative AI LLMs Associate (reported $125), Agentic AI Professional (reported $200). A December half-price promotion on exams appeared in one search summary; confirm it on nvidia.com before relying on it.

## Suggested sequence

1. Learn OpenUSD modules 1–5, then the **Associate** exam.
2. Isaac Sim getting-started material while porting Experiment 01's scenes.
3. Learn OpenUSD modules 6–9 alongside real asset work, then the **Professional** exam.
4. Isaac Lab and ROS 2 as Experiments 02 and 03 require them.
5. Cosmos and GR00T once there is a simulation pipeline to feed and evaluate them.
