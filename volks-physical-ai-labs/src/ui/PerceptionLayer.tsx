import { boxEls } from '../scene/overlayRefs';
import { SPECS } from '../sim/objects';
import { useStore } from '../state/store';

/** 2D boxes and labels; positions are written by PerceptionDriver every frame. */
export function PerceptionLayer() {
  const scenario = useStore((s) => s.scenario);
  const taskId = useStore((s) => s.taskId);
  const stage = useStore((s) => s.stage);
  const sigma = useStore((s) => s.sigmaMm);
  return (
    <div className={`perception ${stage === 'perceiving' ? 'scanning' : ''}`} aria-hidden>
      {scenario.objects.map((o) => {
        const h = SPECS[o.kind].half;
        return (
          <div
            key={scenario.id + o.id}
            className={`bbox ${o.id === taskId ? 'task' : ''} ${o.kind === 'tray' ? 'below' : ''}`}
            ref={(root) => {
              if (root) boxEls.set(o.id, { root, coord: root.querySelector('.coord') as HTMLSpanElement });
              else boxEls.delete(o.id);
            }}
          >
            <i /><i /><i /><i />
            <div className="bbox-label">
              <b>{o.id}</b> <em>{SPECS[o.kind].label}</em>
              <span className="coord" />
              <span>
                {(h[0] * 200).toFixed(1)}×{(h[1] * 200).toFixed(1)}×{(h[2] * 200).toFixed(1)} cm · sim state, σ {sigma} mm
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
