# Publication assets — Experiment 01

Stills are in `docs/media/`. Record clips from cinematic mode (`C`) on your RTX workstation for full frame rate; the images here were rendered with software WebGL.

Replace `[link]` with the deployed URL before posting.

## Shot list (20–30 s clip)

| # | Length | Shot | How |
|---|---|---|---|
| 1 | 3 s | Scene at rest, slow push-in | Cinematic mode, first seconds of the loop |
| 2 | 3 s | Perception boxes scan in | Record with captions |
| 3 | 8 s | Three futures cycle; ghost mug, trajectories; the direct path hits the can | *Mug to tray*, awaiting stage |
| 4 | 2 s | Cursor on **Approve & execute** | Studio mode, screen capture |
| 5 | 7 s | Arm executes the approved arc | Cinematic or `close` camera |
| 6 | 4 s | Predicted vs observed table | Studio mode |

Formats: 16:9 for LinkedIn and X, 9:16 for Shorts/Reels, 1:1 for feed crops. Use **Record 3D view** for a clean plate and **Record with captions** when the labels should be visible.

Alt text for the hero image: "A 3D tabletop scene with a white robot arm, a green mug, a can and a wooden tray. Curved lines show three candidate paths for moving the mug. A side panel lists the three plans with how many simulated rollouts stayed within tolerance, and buttons to approve or reject."

## X

**Post 1 (launch)**

> Experiment 01 from VOLKS Physical AI Labs: Predictive Robotics Studio.
>
> A robot arm proposes three plans, simulates each one forward in physics, and waits for a person to approve.
>
> Runs in the browser. No learned model yet — and the UI says so on every number.
>
> [link]

**Post 2 (the idea)**

> The shortest path looks best on paper.
>
> Simulated forward, it knocks a can off the table in 8 of 8 rollouts.
>
> Showing consequences beats showing scores.

**Post 3 (integrity)**

> A rule I set for this project: never show a simulated result as model performance.
>
> Every figure is tagged PHYS, SCRIPT, HEUR or STATE. "7/8 rollouts within tolerance" is a count, not a confidence.

**Post 4 (what's next)**

> Next for Experiment 01: OpenUSD as the scene format, the same scenarios in Isaac Sim, parallel rollouts in Isaac Lab, then a learned predictor beside the physics one.
>
> Building in public while I study for the OpenUSD certification.

## LinkedIn

> **Predictive Robotics Studio — the first experiment from VOLKS Physical AI Labs**
>
> Robots that plan with predictive models will show people possible futures before they act. I wanted to design that moment.
>
> Predictive Robotics Studio is an interactive 3D simulation that runs in the browser. An articulated arm observes a tabletop, drafts three motion plans, simulates each one forward in physics, and waits. A person approves, overrides or rejects. Then the prediction is compared with what happened.
>
> Three things I cared about:
>
> **Consequences over scores.** The fastest plan is not flagged with a low number. You watch it knock a can across the table in simulation.
>
> **Honesty about what is real.** There is no learned model in this build. Motion is scripted, outcomes come from a physics engine, and the ranking is a hand-written heuristic. Every figure on screen is tagged with its source.
>
> **A real human decision.** Nothing moves without approval, overrides are logged, and stopping mid-motion triggers a safe retract.
>
> Built with TypeScript, React Three Fiber and Rapier. The simulation core is separate from the interface so it can be replaced by NVIDIA Isaac Sim, with OpenUSD as the scene format — that is the next step.
>
> This is the start of a series on design engineering for Physical AI: simulation, spatial interfaces and human-robot interaction.
>
> Try it: [link]
>
> #PhysicalAI #Robotics #DesignEngineering #HumanRobotInteraction #OpenUSD #ThreeJS

## Portfolio card

**Predictive Robotics Studio** — An interactive 3D simulation of robot perception, simulated futures, action selection and human oversight. *Experiment 01 · Simulation, no learned model.*
