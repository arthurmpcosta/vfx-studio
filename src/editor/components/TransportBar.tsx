import { useState, useSyncExternalStore } from 'react';
import { SIMULATION_HZ } from '../../model/project';
import { FRAME_RATES, PLAYBACK_RATES, type PlaybackController, type PlaybackRate } from '../playback';
import { t } from '../strings';
import { NumberField, type GestureHandlers } from './fields';
import { seconds } from './Timeline';

/** Nothing here enters the history. */
const NO_GESTURE: GestureHandlers = { begin: () => {}, end: () => {} };

/** The only component that follows playback, at the controller's throttled rate. */
export function TransportBar(props: { playback: PlaybackController; onFrames: () => void }) {
  const { playback } = props;
  const state = useSyncExternalStore(playback.subscribe, playback.getState);
  const [fps, setFps] = useState<(typeof FRAME_RATES)[number]>(30);
  const step = (count: number, label: string, text: string) => (
    <button type="button" onClick={() => playback.stepBy(count)} title={label} aria-label={label}>
      {text}
    </button>
  );
  const frame = (direction: 1 | -1, label: string, text: string) => (
    <button type="button" onClick={() => playback.stepFrames(direction, fps)} title={label} aria-label={label}>
      {text}
    </button>
  );
  return (
    <section className="transport" aria-label={t.transport}>
      <div className="group">
        <button type="button" className="primary" onClick={() => playback.toggle()}>
          {state.playing ? t.pause : t.play}
        </button>
        <button type="button" onClick={() => playback.reset()}>
          {t.reset}
        </button>
        <select
          aria-label={t.rate}
          title={t.rate}
          value={state.rate}
          onChange={(event) => playback.setRate(Number(event.target.value) as PlaybackRate)}
        >
          {PLAYBACK_RATES.map((rate) => (
            <option key={rate} value={rate}>
              {String(rate).replace('.', ',')}×
            </option>
          ))}
        </select>
      </div>
      <div className="group">
        {step(-10, t.stepBackTen, '−10')}
        {step(-1, t.stepBack, '−1')}
        {step(1, t.step, '+1')}
        {step(10, t.stepTen, '+10')}
      </div>
      <div className="group">
        {frame(-1, t.previousFrame(fps), '◂')}
        <select
          aria-label={t.frameRate}
          title={t.frameRate}
          value={fps}
          onChange={(event) => setFps(Number(event.target.value) as typeof fps)}
        >
          {FRAME_RATES.map((rate) => (
            <option key={rate} value={rate}>
              {rate} fps
            </option>
          ))}
        </select>
        {frame(1, t.nextFrame(fps), '▸')}
        <button type="button" title={t.frames.openHint} onClick={props.onFrames}>
          {t.frames.open}
        </button>
      </div>
      <div className="time">
        <span data-testid="time">
          {seconds(state.timeMs, 3)} / {seconds(state.durationMs, 3)} s
        </span>
        <span className="muted" data-testid="step">
          {t.stepOf(state.step, state.durationSteps)}
        </span>
        <div className="exact-time">
          <NumberField
            compact
            text={{ label: t.exactTime, unit: 'ms' }}
            value={state.timeMs}
            spec={{ kind: 'number', min: 0, max: state.durationMs }}
            gesture={NO_GESTURE}
            onApply={(timeMs) => {
              playback.pause();
              playback.seekTo(Math.round((timeMs * SIMULATION_HZ) / 1000));
              return [];
            }}
          />
          <span className="unit">ms</span>
        </div>
      </div>
      <div className="counters">
        <span data-testid="alive">{t.alive(state.alive)}</span>
        {state.discarded > 0 && <span className="warning">⚠ {t.discarded(state.discarded)}</span>}
      </div>
    </section>
  );
}
