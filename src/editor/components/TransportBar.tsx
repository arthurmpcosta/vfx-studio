import { useSyncExternalStore } from 'react';
import type { PlaybackController } from '../playback';
import { t } from '../strings';

function seconds(ms: number): string {
  return (ms / 1000).toFixed(3).replace('.', ',');
}

/** The only component that follows playback, at the controller's throttled rate. */
export function TransportBar({ playback }: { playback: PlaybackController }) {
  const state = useSyncExternalStore(playback.subscribe, playback.getState);
  return (
    <section className="panel transport" aria-label={t.transport}>
      <div className="group">
        <button type="button" className="primary" onClick={() => playback.toggle()}>
          {state.playing ? t.pause : t.play}
        </button>
        <button type="button" onClick={() => playback.reset()}>
          {t.reset}
        </button>
        <button type="button" onClick={() => playback.stepBy(1)} title={t.step} aria-label={t.step}>
          +1
        </button>
        <button type="button" onClick={() => playback.stepBy(10)} title={t.stepTen} aria-label={t.stepTen}>
          +10
        </button>
      </div>
      <div className="time">
        <span data-testid="time">
          {seconds(state.timeMs)} / {seconds(state.durationMs)} s
        </span>
        <progress aria-label={t.progress} max={state.durationSteps} value={state.step} />
        <span className="muted" data-testid="step">
          {t.stepOf(state.step, state.durationSteps)}
        </span>
      </div>
      <div className="counters">
        <span data-testid="alive">{t.alive(state.alive)}</span>
        {state.discarded > 0 && <span className="warning">⚠ {t.discarded(state.discarded)}</span>}
      </div>
    </section>
  );
}
