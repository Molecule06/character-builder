import { useEffect } from 'react';
import { Stage } from './scene/Stage';
import { boot, resetScenario, toggleRecording, useStore } from './state/store';
import { CinematicHud, useDirector } from './ui/Cinematic';
import { DecisionPanel } from './ui/DecisionPanel';
import { IntegrityPanel } from './ui/IntegrityPanel';
import { PerceptionLayer } from './ui/PerceptionLayer';
import { ScenePanel } from './ui/ScenePanel';
import { Timeline } from './ui/Timeline';
import { CameraBar, TopBar } from './ui/TopBar';

export function App() {
  const stage = useStore((s) => s.stage);
  const cinematic = useStore((s) => s.cinematic);
  const aspect = useStore((s) => s.aspect);
  const panel = useStore((s) => s.panel);
  useDirector();

  useEffect(() => {
    void boot();
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'c') useStore.setState((s) => ({ cinematic: !s.cinematic, aspect: s.cinematic ? 'free' : s.aspect }));
      if (k === 'h') document.body.classList.toggle('clean');
      if (k === 'r' && !useStore.getState().recording) resetScenario();
      if (k === 's' && useStore.getState().recording) void toggleRecording();
      if (k === 'escape') useStore.setState({ cinematic: false, aspect: 'free', panel: 'none' });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  return (
    <div className={`app ${cinematic ? 'cine' : ''} stage-${stage}`}>
      <div className={`frame aspect-${aspect.replace(':', 'x')}`}>
        <div className="stage">
          <Stage />
          <PerceptionLayer />
          <div className="vignette" />
        </div>
      </div>
      {stage === 'loading' && <div className="loading">Starting physics…</div>}
      {cinematic ? (
        <CinematicHud />
      ) : (
        <>
          <TopBar />
          <div className={`side left ${panel === 'scene' ? 'open' : ''}`}>
            <ScenePanel />
          </div>
          <div className="side right">
            <DecisionPanel />
          </div>
          <CameraBar />
          <Timeline />
          {panel === 'integrity' && <IntegrityPanel />}
        </>
      )}
    </div>
  );
}
