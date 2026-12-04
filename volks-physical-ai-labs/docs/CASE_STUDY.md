# Case study — Predictive Robotics Studio

**VOLKS Physical AI Labs · Experiment 01**
Role: concept, interaction design, 3D, simulation and front-end engineering
Stack: TypeScript, React, Three.js / React Three Fiber, Rapier physics

![Studio — plans awaiting approval](media/studio-approval.jpg)

## The question

Robots that plan with predictive models will show people futures before they act. What should that moment look like? What does an operator need to see to approve a motion, pick a different one, or stop it?

Most robotics demos answer with a dashboard beside a video. This experiment puts the decision inside the scene: the alternatives, their simulated consequences and the approval control all live in one 3D view.

## What I built

A browser-based tabletop simulation with an articulated arm and everyday objects, organised around one loop:

**Observe → Propose → Simulate → Approve → Act → Review**

- **Observe.** Object poses are read from the simulator with configurable noise and drawn as boxes with coordinates and dimensions.
- **Propose.** Three motion strategies are planned for the selected object and target.
- **Simulate.** Each plan is run forward in a forked physics world, once nominally and several more times with randomised pose and physical parameters.
- **Approve.** The operator sees each future as a ghost animation, a trajectory and a cloud of sampled end states, then approves, overrides or rejects.
- **Act.** The approved plan runs in the main world. The operator can pause or stop and retract.
- **Review.** Predicted and observed outcomes sit side by side, with a scrubbable recording.

The scene is editable: drag objects, move the target, change the task object, and the predictions change with it.

## Design decisions

### Show consequences, not scores

A plan that takes the shortest path looks efficient on paper. In the *Mug to tray* scenario its rollouts show the carried mug knocking a can across the table, and the card reads "0/8 rollouts within tolerance" with the can's displacement. The operator rejects it because they watched it fail, not because a number was low.

### Tell the truth about every number

The demo has no learned model, and the interface says so. Each figure carries a tag — physics, scripted, heuristic or simulator state — and a "What is real?" sheet explains the grasp rule, the kinematic arm and why predicted and observed values differ. A count of simulated successes is shown as a count, never as a confidence percentage. I treated this as a design constraint rather than a disclaimer: a credible oversight interface cannot be vague about where its claims come from.

### Make prediction error visible

If the predictor and the world were the same simulation, prediction would always be perfect and the review step would be theatre. The rendered world runs at twice the rate with slightly different friction, bounce and mass, and planning uses a noisy reading of the scene. The gap is small and sometimes decisive, which is the situation an operator of a real system is in.

### Keep the human decision real

Nothing moves without approval. Choosing a lower-ranked plan is logged as an override. Stopping mid-motion triggers a safe-stop behaviour — lower, release, retract — instead of freezing with an object in the air. In cinematic mode, where the loop runs unattended, the caption states that approval is automatic.

### Restraint in the visual language

Warm wood, ceramic and brushed metal under a single key light; one accent colour reserved for predictions and the selected object; amber only for outcomes outside tolerance. Overlays are thin and translucent and each one encodes simulation data.

## Engineering notes

- **One runner for prediction and execution.** The plan runner that drives the visible arm is the one used in rollouts, against a copy of the scene. Predictions cannot drift from the behaviour they describe.
- **Analytic inverse kinematics** for a 5-joint, tool-down arm, verified by round-trip tests.
- **A simulation core with no UI dependencies** that runs headless in tests and is shaped to be replaced by Isaac Sim.
- **Zero external assets.** Geometry, textures and lighting are procedural; the app runs offline from a static build.
- **Capture built in.** A cinematic mode with scripted camera, aspect presets and recording produces clips without an editor.

## What I learned

- Simulated futures are most useful where they disagree. The interesting interface work is in presenting failures and disagreement clearly.
- Wherever a kinematic gripper meets dynamic objects, the simulation needs explicit choices about what is modelled. Stating those choices in the product made the demo more convincing, not less.
- A hand-written ranking will happily prefer dropping a mug from height because it is faster. Adding impact speed to the metrics fixed the ranking and was a reminder that an objective only values what it measures.

## Limits and next steps

This is a simulation of a workflow, not evidence of model performance. Grasping is an attachment rule, the arm has no dynamics, and perception is simulator state with noise.

Next: make OpenUSD the scene format, run the same scenarios in Isaac Sim with a production arm model, move rollouts to parallel environments in Isaac Lab, and add a learned predictor beside the physics one so the interface can show where they disagree.

![Review — predicted versus observed](media/studio-review.jpg)
