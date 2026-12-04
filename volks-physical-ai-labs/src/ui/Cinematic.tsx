/**
 * Cinematic mode: interface chrome is removed, the camera follows a slow
 * scripted move, and a director loop runs the whole pipeline hands-free.
 * Approval is automatic here and is labelled as such on screen.
 */
import { useEffect } from 'react';
import { approve, nextScenario, perceiveAndPropose, toggleRecording, useStore, type Aspect } from '../state/store';
import { Pipeline } from './TopBar';

export function useDirector() {
  const cinematic = useStore((s) => s.cinematic);
  const stage = useStore((s) => s.stage);
  useEffect(() => {
    if (!cinematic) return;
    const timers: number[] = [];
    const after = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    if (stage === 'idle') after(1800, () => void perceiveAndPropose());
    if (stage === 'awaiting') {
      const ids = useStore.getState().evaluation!.candidates.map((c) => c.id);
      [...ids].reverse().forEach((id, i) => after(600 + i * 2600, () => useStore.setState({ hoverId: id })));
      after(600 + ids.length * 2600, () => {
        useStore.setState({ hoverId: null });
        approve('auto');
      });
    }
    if (stage === 'review') after(5000, nextScenario);
    return () => timers.forEach(clearTimeout);
  }, [cinematic, stage]);
}

const CAPTION: Record<string, string> = {
  idle: 'Scene at rest',
  perceiving: 'Reading the scene',
  proposing: 'Simulating alternative futures',
  awaiting: 'Comparing simulated outcomes',
  executing: 'Executing the selected plan',
  review: 'Predicted versus observed',
};
const ASPECTS: Aspect[] = ['free', '16:9', '9:16', '1:1'];

export function CinematicHud() {
  const stage = useStore((s) => s.stage);
  const scenario = useStore((s) => s.scenario);
  const aspect = useStore((s) => s.aspect);
  const recording = useStore((s) => s.recording);
  const focus = useStore((s) => s.evaluation?.candidates.find((c) => c.id === (s.hoverId ?? s.selectedId)));
  const result = useStore((s) => s.result);
  let detail = scenario.brief;
  if (stage === 'awaiting' && focus) detail = `${focus.strategy.name} — ${focus.successCount}/${focus.samples.length} physics rollouts within tolerance`;
  if (stage === 'executing') detail = 'Auto-approved for this demo loop. In the studio, a person approves every plan.';
  if (stage === 'review' && result) detail = result.outcome.success ? 'Observed outcome within tolerance' : 'Observed outcome outside tolerance';
  return (
    <>
      <div className={`cine-top hud`}>
        <Pipeline />
      </div>
      <div className="cine-lower hud">
        <div className="brand-lab">VOLKS Physical AI Labs · Experiment 01 · {scenario.name}</div>
        <div className="cine-caption">{CAPTION[stage] ?? ''}</div>
        <div className="cine-detail">{detail}</div>
        <div className="cine-fine">Simulation · scripted motion plans · physics rollouts · no learned model</div>
      </div>
      <div className={`cine-controls ${recording ? 'rec' : ''}`}>
        <div className="seg">
          {ASPECTS.map((a) => (
            <button key={a} className={aspect === a ? 'on' : ''} onClick={() => useStore.setState({ aspect: a })}>
              {a}
            </button>
          ))}
        </div>
        {recording ? (
          <button className="btn small danger" onClick={() => void toggleRecording()}>
            ■ Stop &amp; save
          </button>
        ) : (
          <>
            <button className="btn small" onClick={() => void toggleRecording('view')} title="Records the 3D view only, at the chosen aspect ratio">
              ● Record 3D view
            </button>
            <button className="btn small" onClick={() => void toggleRecording('tab')} title="Captures this browser tab, including captions and labels">
              ● Record with captions
            </button>
          </>
        )}
        <button className="btn small" onClick={() => useStore.setState({ cinematic: false, aspect: 'free' })}>
          Exit
        </button>
        <span className="keys">{recording ? 'S stops recording' : 'H hides all overlays'}</span>
      </div>
    </>
  );
}
