/**
 * The human-oversight surface: propose → inspect alternatives → approve,
 * override or reject → supervise → compare prediction with outcome.
 */
import { useEffect, useState } from 'react';
import { engine } from '../sim/engine';
import { ROLLOUT_DT, TOLERANCE, type Candidate } from '../sim/rollout';
import type { Outcome } from '../sim/types';
import { approve, nextScenario, perceiveAndPropose, reject, resetScenario, setPlayback, stopAndRetract, togglePause, useStore } from '../state/store';
import { Label, PHASE_LABEL, Tag, mm, sec } from './bits';

function Idle() {
  const taskId = useStore((s) => s.taskId);
  const target = useStore((s) => s.target);
  return (
    <>
      <Label>Task</Label>
      <p className="task">
        Move <b className="mono">{taskId}</b> to the target ring at{' '}
        <span className="mono">
          x {(target[0] * 100).toFixed(0)}, z {(target[1] * 100).toFixed(0)} cm
        </span>
        .
      </p>
      <p className="hint">
        The system will read the scene, draft three motion plans, simulate each one forward and rank them. Nothing moves until you approve a plan.
      </p>
      <button className="btn primary wide" onClick={() => void perceiveAndPropose()}>
        Perceive scene &amp; propose plans
      </button>
    </>
  );
}

function Working() {
  const stage = useStore((s) => s.stage);
  const progress = useStore((s) => s.progress);
  const samples = useStore((s) => s.samples);
  return (
    <>
      <Label>{stage === 'perceiving' ? 'Observing' : 'Simulating futures'}</Label>
      {stage === 'perceiving' ? (
        <p className="task">
          Reading object poses from the simulator <Tag k="truth" />
        </p>
      ) : (
        <>
          <p className="task">
            Running {3 * (samples + 1)} physics rollouts <Tag k="physics" />
          </p>
          <div className="bar">
            <div style={{ width: `${progress * 100}%` }} />
          </div>
        </>
      )}
    </>
  );
}

function CandidateCard({ c, rank, selected }: { c: Candidate; rank: number; selected: boolean }) {
  const n = c.samples.length;
  const verdict = c.successCount === n ? 'good' : c.successCount === 0 ? 'bad' : 'mixed';
  return (
    <button
      className={`cand ${selected ? 'on' : ''} ${verdict}`}
      onClick={() => useStore.setState({ selectedId: c.id })}
      onPointerEnter={() => useStore.setState({ hoverId: c.id })}
      onPointerLeave={() => useStore.setState({ hoverId: null })}
      aria-pressed={selected}
    >
      <div className="cand-head">
        <span className="rank">{rank === 1 ? 'Ranked 1st' : rank === 2 ? '2nd' : '3rd'}</span>
        <strong>{c.strategy.name}</strong>
      </div>
      <p>{c.strategy.summary}</p>
      <div className="pips" title={`${c.successCount} of ${n} randomised rollouts met every tolerance`}>
        {c.samples.map((o, i) => (
          <i key={i} className={o.success ? 'ok' : ''} />
        ))}
        <span>
          {c.successCount}/{n} rollouts within tolerance <Tag k="physics" />
        </span>
      </div>
      <dl className="metrics">
        <div>
          <dt>Placement err.</dt>
          <dd>{mm(c.meanPlaceError)}</dd>
        </div>
        <div>
          <dt>Max disturbance</dt>
          <dd className={c.maxDisturbance > TOLERANCE.disturbance ? 'warn' : ''}>{mm(c.maxDisturbance)}</dd>
        </div>
        <div>
          <dt>Impact speed</dt>
          <dd>{c.meanImpact.toFixed(2)} m/s</dd>
        </div>
        <div>
          <dt>Duration</dt>
          <dd>{sec(c.plan.duration)}</dd>
        </div>
      </dl>
      <div className="score">
        <span>
          Rank score <Tag k="heuristic" />
        </span>
        <span className="mono">
          {c.score.toFixed(1)} = {c.parts.success.toFixed(0)} success {c.parts.disturbance.toFixed(0)} disturb. {c.parts.placement.toFixed(0)} place {c.parts.impact.toFixed(0)} impact {c.parts.time.toFixed(0)} time
        </span>
      </div>
      {c.nominal.disturbedId && c.nominal.disturbance > TOLERANCE.disturbance && (
        <div className="note warn">Nominal rollout displaces {c.nominal.disturbedId} by {mm(c.nominal.disturbance)}.</div>
      )}
      {!c.nominal.graspOk && <div className="note warn">Nominal rollout fails the grasp check.</div>}
    </button>
  );
}

function Awaiting() {
  const ev = useStore((s) => s.evaluation)!;
  const selectedId = useStore((s) => s.selectedId);
  const sel = ev.candidates.find((c) => c.id === selectedId);
  const override = sel && sel.id !== ev.candidates[0].id;
  return (
    <>
      <Label>Proposed plans · awaiting your decision</Label>
      <div className="cands">
        {ev.candidates.map((c, i) => (
          <CandidateCard key={c.id} c={c} rank={i + 1} selected={c.id === selectedId} />
        ))}
      </div>
      <p className="hint">
        {ev.rollouts} rollouts at {Math.round(1 / ROLLOUT_DT)} Hz in {ev.ms.toFixed(0)} ms. Hover a plan to preview its simulated future.
      </p>
      <div className="row sticky">
        <button className="btn primary grow" onClick={() => approve('human')}>
          {override ? 'Override & execute' : 'Approve & execute'}
        </button>
        <button className="btn" onClick={reject}>
          Reject
        </button>
      </div>
    </>
  );
}

function Executing() {
  const approved = useStore((s) => s.approved)!;
  const paused = useStore((s) => s.paused);
  const [phase, setPhase] = useState('approach');
  useEffect(() => {
    const id = setInterval(() => setPhase(engine.view.phase), 100);
    return () => clearInterval(id);
  }, []);
  const phases = approved.plan.segments.map((s) => s.phase);
  return (
    <>
      <Label>Executing · {approved.strategy.name}</Label>
      <ol className="phases">
        {[...phases, 'settle'].map((p, i) => (
          <li key={i} className={p === phase ? 'on' : ''}>
            {PHASE_LABEL[p]}
          </li>
        ))}
      </ol>
      <p className="hint">
        Motion is a scripted waypoint plan <Tag k="scripted" /> acting on a physics world <Tag k="physics" />. You can halt it at any point.
      </p>
      <div className="row sticky">
        <button className="btn grow" onClick={togglePause}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button className="btn danger grow" onClick={stopAndRetract}>
          Stop &amp; retract
        </button>
      </div>
    </>
  );
}

function Compare({ label, p, o, fmt, tol }: { label: string; p: number; o: number; fmt: (v: number) => string; tol?: number }) {
  return (
    <tr>
      <th>{label}</th>
      <td>{fmt(p)}</td>
      <td className={tol !== undefined && o > tol ? 'warn' : ''}>{fmt(o)}</td>
      <td className="dim">{Number.isFinite(o - p) ? `${o - p >= 0 ? '+' : '−'}${fmt(Math.abs(o - p))}` : '—'}</td>
    </tr>
  );
}

function Review() {
  const result = useStore((s) => s.result)!;
  const approved = useStore((s) => s.approved)!;
  const p: Outcome = approved.nominal;
  const o = result.outcome;
  const gap =
    p.finalPose && o.finalPose ? Math.hypot(p.finalPose.p[0] - o.finalPose.p[0], p.finalPose.p[1] - o.finalPose.p[1], p.finalPose.p[2] - o.finalPose.p[2]) : NaN;
  const deg = (v: number) => `${v.toFixed(1)}°`;
  return (
    <>
      <Label>Review · predicted vs observed</Label>
      <div className={`verdict ${result.aborted ? 'mixed' : o.success ? 'good' : 'bad'}`}>
        {result.aborted ? 'Stopped by operator' : o.success ? 'Observed outcome within tolerance' : 'Observed outcome outside tolerance'}
        <span>
          Prediction {p.success ? 'expected success' : 'expected failure'} · final-pose gap {mm(gap)}
        </span>
      </div>
      <table className="compare">
        <thead>
          <tr>
            <th />
            <th>
              Predicted <Tag k="physics" />
            </th>
            <th>
              Observed <Tag k="physics" />
            </th>
            <th>Δ</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Grasp check</th>
            <td>{p.graspOk ? 'pass' : 'fail'}</td>
            <td className={o.graspOk ? '' : 'warn'}>{o.graspOk ? 'pass' : 'fail'}</td>
            <td />
          </tr>
          <Compare label="Placement error" p={p.placeError} o={o.placeError} fmt={mm} />
          <Compare label="Height error" p={p.heightError} o={o.heightError} fmt={mm} tol={TOLERANCE.height} />
          <Compare label="Tilt" p={p.tilt} o={o.tilt} fmt={deg} tol={TOLERANCE.tilt} />
          <Compare label="Disturbance" p={p.disturbance} o={o.disturbance} fmt={mm} tol={TOLERANCE.disturbance} />
          <Compare label="Impact speed" p={p.impact} o={o.impact} fmt={(v) => `${v.toFixed(2)} m/s`} />
          <Compare label="Duration" p={p.duration} o={o.duration} fmt={sec} />
        </tbody>
      </table>
      <p className="hint">
        Predicted: 60 Hz rollout of the perceived scene, nominal parameters. Observed: the rendered 120 Hz world with offset friction, restitution and mass. The translucent object marks the predicted end pose.
      </p>
      {result.events.length > 0 && (
        <ul className="events">
          {result.events.map((e, i) => (
            <li key={i}>
              <span className="mono">{e.t.toFixed(2)}s</span> {e.type === 'grasp-ok' ? 'Grasp attached' : e.type === 'grasp-failed' ? `Grasp failed — ${e.detail}` : 'Released'}
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button className="btn grow" onClick={() => setPlayback(0, true)}>
          Replay
        </button>
        <button className="btn grow" onClick={() => void perceiveAndPropose()}>
          Plan again
        </button>
      </div>
      <div className="row">
        <button className="btn grow" onClick={resetScenario}>
          Reset scene
        </button>
        <button className="btn grow" onClick={nextScenario}>
          Next scenario
        </button>
      </div>
    </>
  );
}

function DecisionLog() {
  const log = useStore((s) => s.log);
  if (!log.length) return null;
  return (
    <section className="log">
      <Label>Decision log</Label>
      <ul>
        {log.slice(0, 6).map((l) => (
          <li key={l.id} className={l.actor}>
            <span className="actor">{l.actor}</span>
            {l.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DecisionPanel() {
  const stage = useStore((s) => s.stage);
  return (
    <div className="panel">
      <section>
        {stage === 'idle' && <Idle />}
        {(stage === 'perceiving' || stage === 'proposing') && <Working />}
        {stage === 'awaiting' && <Awaiting />}
        {stage === 'executing' && <Executing />}
        {stage === 'review' && <Review />}
      </section>
      <DecisionLog />
    </div>
  );
}
