import { useStore } from '../state/store';
import { PROVENANCE, Tag, type Prov } from './bits';

export function IntegrityPanel() {
  const close = () => useStore.setState({ panel: 'none' });
  return (
    <div className="modal" onClick={close}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="What is real in this demo">
        <button className="icon close" onClick={close} aria-label="Close">×</button>
        <h2>What is real in this demo</h2>
        <p>
          This is a simulation study of an oversight workflow. It contains <strong>no learned model</strong>: no neural
          perception, no world model, no trained policy. Every figure on screen is tagged with where it came from.
        </p>
        <dl>
          {(Object.keys(PROVENANCE) as Prov[]).map((k) => (
            <div key={k}>
              <dt>
                <Tag k={k} /> {PROVENANCE[k].name}
              </dt>
              <dd>{PROVENANCE[k].text}</dd>
            </div>
          ))}
        </dl>
        <h3>How to read the numbers</h3>
        <ul>
          <li><strong>“k of N rollouts within tolerance”</strong> counts simulated outcomes under randomised pose, friction, restitution and mass. It is not a confidence score.</li>
          <li><strong>Predicted</strong> values come from a 60 Hz rollout of the perceived scene with nominal parameters. <strong>Observed</strong> values come from the rendered 120 Hz world, whose parameters are deliberately offset. The gap between them is a designed stand-in for model-versus-reality error.</li>
          <li><strong>Grasping</strong> is a rigid attachment that engages when a geometric check passes. Finger contact forces are not modelled.</li>
          <li><strong>The arm</strong> is a 5-joint kinematic chain; it pushes objects but nothing pushes back on it.</li>
        </ul>
      </div>
    </div>
  );
}
