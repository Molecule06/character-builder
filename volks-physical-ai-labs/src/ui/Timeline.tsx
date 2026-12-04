import { useEffect, useRef } from 'react';
import { engine } from '../sim/engine';
import { segmentStarts } from '../sim/planner';
import { SETTLE_TIME } from '../sim/rollout';
import { resetScenario, setPlayback, useStore } from '../state/store';
import { PHASE_LABEL } from './bits';

export function Timeline() {
  const stage = useStore((s) => s.stage);
  const playing = useStore((s) => s.playing);
  const approved = useStore((s) => s.approved);
  const result = useStore((s) => s.result);
  const preview = useStore((s) => s.evaluation?.candidates.find((c) => c.id === (s.hoverId ?? s.selectedId)));
  const head = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const track = useRef<HTMLDivElement>(null);

  const plan = stage === 'awaiting' ? preview?.plan : approved?.plan;
  const aborted = result?.aborted;
  const total = stage === 'review' ? engine.duration : plan ? plan.duration + SETTLE_TIME : 0;
  const marks = plan && !aborted ? [...segmentStarts(plan), { t: plan.duration, phase: 'settle' as const }] : [];

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const s = useStore.getState();
      let t = 0;
      let span = total;
      if (s.stage === 'executing') {
        t = engine.duration;
        span = Math.max(total, t);
      } else if (s.stage === 'review') {
        span = engine.duration;
        if (engine.playbackT !== null) {
          if (s.playing) {
            engine.playbackT = Math.min(span, engine.playbackT + dt);
            if (engine.playbackT >= span) useStore.setState({ playing: false });
          }
          t = engine.playbackT;
        } else t = span;
      }
      const f = span > 0 ? Math.min(1, t / span) : 0;
      if (head.current) head.current.style.left = `${f * 100}%`;
      if (fill.current) fill.current.style.width = `${f * 100}%`;
      if (time.current) time.current.textContent = `${t.toFixed(2)} / ${span.toFixed(2)} s`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [total]);

  const scrub = (e: React.PointerEvent) => {
    if (stage !== 'review' || !track.current) return;
    const r = track.current.getBoundingClientRect();
    setPlayback(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * engine.duration, false);
  };

  const canPlay = stage === 'review';
  return (
    <footer className="timeline">
      <button
        className="btn round"
        disabled={!canPlay}
        aria-label={playing ? 'Pause playback' : 'Play recording'}
        onClick={() => {
          if (playing) setPlayback(engine.playbackT, false);
          else setPlayback(engine.playbackT === null || engine.playbackT >= engine.duration - 0.01 ? 0 : engine.playbackT, true);
        }}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <div className="tl-main">
        <div className="tl-meta">
          <span className="label">
            {stage === 'awaiting' ? 'Plan preview' : stage === 'executing' ? 'Live' : stage === 'review' ? (engine.playbackT === null ? 'Recorded · live view' : 'Recorded · playback') : 'Timeline'}
          </span>
          <span className="mono" ref={time} />
        </div>
        <div
          className={`track ${canPlay ? 'scrub' : ''}`}
          ref={track}
          onPointerDown={(e) => {
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            scrub(e);
          }}
          onPointerMove={(e) => e.buttons === 1 && scrub(e)}
        >
          {marks.map((m, i) => {
            const end = i + 1 < marks.length ? marks[i + 1].t : total;
            return (
              <div key={i} className={`seg-mark ${m.phase}`} style={{ left: `${(m.t / total) * 100}%`, width: `${((end - m.t) / total) * 100}%` }}>
                <span>{PHASE_LABEL[m.phase]}</span>
              </div>
            );
          })}
          {!plan && <div className="empty">No plan yet — the timeline fills once a plan is proposed.</div>}
          <div className="fill" ref={fill} />
          <div className="head" ref={head} />
        </div>
      </div>
      {stage === 'review' && (
        <button className="btn small" onClick={() => setPlayback(null)} title="Return to the live world">
          Live
        </button>
      )}
      <button className="btn small" onClick={resetScenario} disabled={stage === 'perceiving' || stage === 'proposing'}>
        Reset
      </button>
    </footer>
  );
}
