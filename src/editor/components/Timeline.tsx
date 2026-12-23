import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { LAYER_FIELDS, SIMULATION_HZ, type Layer, type Project } from '../../model/project';
import type { PlaybackController } from '../playback';
import type { EditorState, EditorStore } from '../store';
import { t } from '../strings';
import { applyPendingText } from './fields';

/** Dragging lands on round times; fields and arrow keys reach any other. */
const SNAP_MS = 10;
const TICKS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000] as const;

export function seconds(ms: number, digits = 2): string {
  return (ms / 1000).toFixed(digits).replace('.', ',');
}

const snap = (ms: number) => Math.round(ms / SNAP_MS) * SNAP_MS;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const MIN_DURATION = LAYER_FIELDS.durationMs.min;

type Edge = 'move' | 'start' | 'end';

/** New window after moving a bar or one of its edges by `deltaMs`. */
export function moveWindow(
  layer: Pick<Layer, 'startMs' | 'durationMs'>,
  edge: Edge,
  deltaMs: number,
  projectMs: number,
): Pick<Layer, 'startMs' | 'durationMs'> {
  const { startMs, durationMs } = layer;
  const end = startMs + durationMs;
  switch (edge) {
    case 'move':
      // Part of the bar always stays inside the project, so it can be dragged back.
      return { startMs: clamp(snap(startMs + deltaMs), 0, Math.max(0, projectMs - MIN_DURATION)), durationMs };
    case 'start': {
      const start = clamp(snap(startMs + deltaMs), 0, end - MIN_DURATION);
      return { startMs: start, durationMs: end - start };
    }
    case 'end':
      return {
        startMs,
        durationMs: clamp(snap(end + deltaMs) - startMs, MIN_DURATION, LAYER_FIELDS.durationMs.max),
      };
  }
}

/** Longest time particles can outlive the emission window. */
function tailMs(layer: Layer): number {
  if (layer.type !== 'emitter') return 0;
  const { lifeMs, lifeVariation, trailEnabled, trailMs } = layer.properties;
  return lifeMs * (1 + lifeVariation) + (trailEnabled ? trailMs : 0);
}

export function Timeline(props: { state: EditorState; store: EditorStore; playback: PlaybackController }) {
  const { state, store, playback } = props;
  const { project, selectedLayerId } = state;
  return (
    <section className="timeline" aria-label={t.timeline}>
      <Ruler project={project} playback={playback} />
      <ul className="tracks">
        {project.layers.toReversed().map((layer) => (
          <li key={layer.id} className={layer.visible ? undefined : 'layer-hidden'}>
            <button
              type="button"
              className="track-name"
              aria-pressed={layer.id === selectedLayerId}
              onClick={() => store.selectLayer(layer.id)}
            >
              {layer.name}
            </button>
            <Track layer={layer} project={project} store={store} selected={layer.id === selectedLayerId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Ruler({ project, playback }: { project: Project; playback: PlaybackController }) {
  const { durationMs } = project;
  const ruler = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  /** While scrubbing: whether to resume playing afterwards. */
  const resume = useRef<boolean | null>(null);

  useEffect(
    () =>
      // Moved directly: following the playhead must not render the panel.
      playback.followTime((timeMs) => {
        head.current!.style.left = `${(Math.min(timeMs, durationMs) / durationMs) * 100}%`;
        ruler.current!.setAttribute('aria-valuenow', String(Math.round(timeMs)));
        ruler.current!.setAttribute('aria-valuetext', t.timeOf(seconds(timeMs)));
      }),
    [playback, durationMs],
  );

  const seek = (timeMs: number) => playback.seekTo(Math.round((clamp(timeMs, 0, durationMs) * SIMULATION_HZ) / 1000));
  const seekToPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    seek(((event.clientX - box.left) / box.width) * durationMs);
  };
  const finish = () => {
    if (resume.current) playback.play();
    resume.current = null;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const steps = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[event.key];
    if (steps) playback.stepBy(event.shiftKey ? steps * 10 : steps);
    else if (event.key === 'Home') seek(0);
    else if (event.key === 'End') seek(durationMs);
    else return;
    event.preventDefault();
  };

  const wanted = durationMs / 10;
  const interval = TICKS.find((tick) => tick >= wanted) ?? TICKS.at(-1)!;
  const ticks = Array.from({ length: Math.floor(durationMs / interval) + 1 }, (_, i) => i * interval);
  return (
    <div className="ruler-row">
      <span className="track-name muted">{t.timeline}</span>
      <div
        ref={ruler}
        className="ruler"
        role="slider"
        tabIndex={0}
        aria-label={t.playhead}
        aria-valuemin={0}
        aria-valuemax={durationMs}
        aria-valuenow={0}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          resume.current = playback.getState().playing;
          playback.pause();
          seekToPointer(event);
        }}
        onPointerMove={(event) => {
          if (resume.current !== null) seekToPointer(event);
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        {ticks.map((tick) => (
          <span key={tick} className="tick" style={{ left: `${(tick / durationMs) * 100}%` }}>
            {tick < durationMs * 0.97 && seconds(tick, interval < 100 ? 2 : 1)}
          </span>
        ))}
        <div ref={head} className="playhead" data-testid="playhead" />
      </div>
    </div>
  );
}

function Track(props: { layer: Layer; project: Project; store: EditorStore; selected: boolean }) {
  const { layer, project, store, selected } = props;
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ edge: Edge; fromX: number; layer: Layer } | null>(null);
  const percent = (ms: number) => `${(ms / project.durationMs) * 100}%`;
  const patch = (window: Pick<Layer, 'startMs' | 'durationMs'>) =>
    store.dispatch({ type: 'layer', layerId: layer.id, patch: window });

  const begin = (edge: Edge) => (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    applyPendingText();
    store.selectLayer(layer.id);
    track.current!.setPointerCapture(event.pointerId);
    store.beginGesture();
    const current = store.getState().project.layers.find((item) => item.id === layer.id)!;
    setDrag({ edge, fromX: event.clientX, layer: current });
  };
  const finish = () => {
    if (!drag) return;
    setDrag(null);
    store.endGesture();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    patch(moveWindow(layer, event.shiftKey ? 'end' : 'move', direction * SNAP_MS, project.durationMs));
  };

  return (
    <div
      ref={track}
      className="track"
      onPointerMove={(event) => {
        if (!drag) return;
        const delta = ((event.clientX - drag.fromX) / track.current!.clientWidth) * project.durationMs;
        patch(moveWindow(drag.layer, drag.edge, delta, project.durationMs));
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <div
        className="tail"
        style={{ left: percent(layer.startMs + layer.durationMs), width: percent(tailMs(layer)) }}
      />
      <div
        className={selected ? 'bar selected' : 'bar'}
        data-type={layer.type}
        role="button"
        tabIndex={0}
        aria-label={t.layerBar(layer.name, seconds(layer.startMs), seconds(layer.durationMs))}
        style={{ left: percent(layer.startMs), width: percent(layer.durationMs) }}
        onPointerDown={begin('move')}
        onKeyDown={onKeyDown}
      >
        <span className="edge" title={t.resizeStart} onPointerDown={begin('start')} />
        <span className="edge" title={t.resizeEnd} onPointerDown={begin('end')} />
      </div>
    </div>
  );
}
