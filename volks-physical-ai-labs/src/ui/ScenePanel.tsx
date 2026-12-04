import { engine } from '../sim/engine';
import { download, framesToJointTrajectory, sceneToUsda } from '../sim/export';
import { SPECS } from '../sim/objects';
import { SCENARIOS } from '../sim/scenarios';
import { invalidate, loadScenario, resetScenario, selectTask, useStore } from '../state/store';
import { Label, Tag } from './bits';

export function ScenePanel() {
  const scenario = useStore((s) => s.scenario);
  const taskId = useStore((s) => s.taskId);
  const stage = useStore((s) => s.stage);
  const samples = useStore((s) => s.samples);
  const sigmaMm = useStore((s) => s.sigmaMm);
  const hasRun = useStore((s) => s.result !== null);
  const locked = stage === 'executing' || stage === 'perceiving' || stage === 'proposing';
  const setting = (patch: { samples?: number; sigmaMm?: number }) => {
    invalidate();
    useStore.setState(patch);
  };
  return (
    <div className="panel">
      <section>
        <Label>Scenario</Label>
        <div className="scenarios">
          {SCENARIOS.map((s) => (
            <button key={s.id} className={`scenario ${s.id === scenario.id ? 'on' : ''}`} disabled={locked} onClick={() => loadScenario(s.id)}>
              <strong>{s.name}</strong>
              <span>{s.brief}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <Label>Scene objects</Label>
        <ul className="objects">
          {scenario.objects.map((o) => {
            const graspable = !!SPECS[o.kind].grasp;
            return (
              <li key={o.id}>
                <button className={o.id === taskId ? 'on' : ''} disabled={!graspable || locked} onClick={() => selectTask(o.id)}>
                  <span className="mono">{o.id}</span>
                  <span className="dim">{o.id === taskId ? 'task object' : graspable ? SPECS[o.kind].label : 'not graspable'}</span>
                </button>
                <button className="icon" disabled={locked} title="Rotate 30°" onClick={() => (invalidate(), engine.rotateObject(o.id, Math.PI / 6))}>
                  ↻
                </button>
              </li>
            );
          })}
        </ul>
        <p className="hint">Drag any object or the target ring in the 3D view. Click an object to make it the task.</p>
      </section>

      <section>
        <Label>Prediction settings</Label>
        <label className="slider">
          <span>
            Rollouts per plan <Tag k="physics" />
          </span>
          <output>{samples}</output>
          <input type="range" min={4} max={24} step={4} value={samples} disabled={locked} onChange={(e) => setting({ samples: +e.target.value })} />
        </label>
        <label className="slider">
          <span>
            Perception noise σ <Tag k="truth" />
          </span>
          <output>{sigmaMm} mm</output>
          <input type="range" min={0} max={12} step={1} value={sigmaMm} disabled={locked} onChange={(e) => setting({ sigmaMm: +e.target.value })} />
        </label>
        <p className="hint">More rollouts spend more compute on the same fixed planner — a small stand-in for inference-time scaling.</p>
      </section>

      <section>
        <Label>Export</Label>
        <div className="row">
          <button className="btn small" onClick={() => download(`${scenario.id}.usda`, sceneToUsda(engine.state()))}>Scene .usda</button>
          <button
            className="btn small"
            disabled={!hasRun}
            onClick={() => download(`${scenario.id}-trajectory.json`, JSON.stringify(framesToJointTrajectory(engine.frames), null, 1), 'application/json')}
          >
            Joint trajectory
          </button>
          <button className="btn small" disabled={locked} onClick={resetScenario}>Reset scene</button>
        </div>
      </section>
    </div>
  );
}
