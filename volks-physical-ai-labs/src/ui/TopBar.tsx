import { setCamera, useStore, type CameraPreset, type Stage } from '../state/store';

const STEPS: { id: string; label: string; on: Stage[] }[] = [
  { id: 'observe', label: 'Observe', on: ['perceiving'] },
  { id: 'propose', label: 'Propose', on: ['proposing'] },
  { id: 'simulate', label: 'Simulate', on: ['proposing'] },
  { id: 'approve', label: 'Approve', on: ['awaiting'] },
  { id: 'act', label: 'Act', on: ['executing'] },
  { id: 'review', label: 'Review', on: ['review'] },
];
const ORDER: Stage[] = ['idle', 'perceiving', 'proposing', 'awaiting', 'executing', 'review'];
const CAMS: CameraPreset[] = ['hero', 'front', 'top', 'side', 'close'];

export function Pipeline() {
  const stage = useStore((s) => s.stage);
  const at = ORDER.indexOf(stage);
  return (
    <ol className="pipeline" aria-label="Pipeline stage">
      {STEPS.map((s, i) => {
        const active = s.on.includes(stage);
        const done = !active && at > ORDER.indexOf(s.on[0]);
        return (
          <li key={s.id} className={active ? 'active' : done ? 'done' : ''}>
            <span className="n">{String(i + 1).padStart(2, '0')}</span>
            {s.label}
          </li>
        );
      })}
    </ol>
  );
}

export function TopBar() {
  const showBoxes = useStore((s) => s.showBoxes);
  const showPaths = useStore((s) => s.showPaths);
  const showGhosts = useStore((s) => s.showGhosts);
  const toggle = (k: 'showBoxes' | 'showPaths' | 'showGhosts') => useStore.setState((s) => ({ [k]: !s[k] }) as never);
  return (
    <header className="top">
      <div className="brand">
        <button className="menu" aria-label="Scene panel" onClick={() => useStore.setState((s) => ({ panel: s.panel === 'scene' ? 'none' : 'scene' }))}>
          ☰
        </button>
        <div>
          <div className="brand-lab">VOLKS Physical AI Labs · Experiment 01</div>
          <h1>Predictive Robotics Studio</h1>
        </div>
      </div>
      <Pipeline />
      <div className="tools">
        <div className="seg" role="group" aria-label="Overlays">
          <button className={showBoxes ? 'on' : ''} onClick={() => toggle('showBoxes')} title="Perception boxes">Boxes</button>
          <button className={showPaths ? 'on' : ''} onClick={() => toggle('showPaths')} title="Planned trajectories">Paths</button>
          <button className={showGhosts ? 'on' : ''} onClick={() => toggle('showGhosts')} title="Predicted outcomes">Futures</button>
        </div>
        <button className="btn ghost" onClick={() => useStore.setState({ panel: 'integrity' })}>What is real?</button>
        <button className="btn ghost" onClick={() => useStore.setState({ cinematic: true, panel: 'none' })} title="Cinematic mode (C)">
          Cinematic
        </button>
      </div>
    </header>
  );
}

export function CameraBar() {
  const cam = useStore((s) => s.camera.preset);
  return (
    <div className="seg cams" role="group" aria-label="Camera">
      {CAMS.map((c) => (
        <button key={c} className={cam === c ? 'on' : ''} onClick={() => setCamera(c)}>
          {c}
        </button>
      ))}
    </div>
  );
}
