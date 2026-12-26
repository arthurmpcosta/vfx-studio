import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { DecodedImages } from '../../renderer/assetTextures';
import {
  paneGrid,
  PreviewRenderer,
  type PreviewBackground,
  type PreviewView,
  type RendererStats,
} from '../../renderer/previewRenderer';
import type { PlaybackController } from '../playback';
import { t } from '../strings';
import { CheckField } from './fields';

const ZOOM_LEVELS = [0.25, 0.5, 1, 2, 3, 4, 6, 8, 12, 16] as const;
const BACKGROUNDS = {
  checker: ['checker'],
  dark: ['dark'],
  light: ['light'],
  both: ['dark', 'light'],
} as const satisfies Record<string, readonly PreviewBackground[]>;
type BackgroundChoice = keyof typeof BACKGROUNDS;
const PAN_STEP = 32;
const CENTRED = { x: 0, y: 0 };
const SURROUND = 0x12161b;

type Status = 'starting' | 'ready' | 'unavailable' | 'lost';

interface Size {
  readonly width: number;
  readonly height: number;
}

/** Whole multiples keep pixels uniform; only shrinking uses fractional zoom. */
export function fitZoom(host: Size, canvas: Size): number {
  const zoom = Math.min(host.width / canvas.width, host.height / canvas.height);
  return zoom >= 1 ? Math.floor(zoom) : Math.max(0.05, zoom);
}

export function PreviewPanel(props: {
  playback: PlaybackController;
  /** Every effect on screen: the one being edited and, side by side, the reference. */
  effects: readonly { readonly label: string; readonly canvas: Size }[];
  images: DecodedImages;
  /** Controls and label of the A/B comparison. */
  compare: ReactNode;
  comparingWith: string | null;
  onRenderer?: (renderer: PreviewRenderer | null) => void;
}) {
  const { playback, effects, images, onRenderer } = props;
  const { canvas } = effects[0]!;
  const hostRef = useRef<HTMLDivElement>(null);
  const [renderer, setRenderer] = useState<PreviewRenderer | null>(null);
  const [status, setStatus] = useState<Status>('starting');
  const [stats, setStats] = useState<RendererStats | null>(null);
  const [host, setHost] = useState<Size>({ width: 1, height: 1 });
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [pan, setPan] = useState(CENTRED);
  const [grab, setGrab] = useState<{ x: number; y: number } | null>(null);
  const [background, setBackground] = useState<BackgroundChoice>('checker');
  const [options, setOptions] = useState<Pick<PreviewView, 'smoothing' | 'showOrigin'>>({
    smoothing: false,
    showOrigin: false,
  });

  useEffect(() => {
    let cancelled = false;
    let release = () => {};
    PreviewRenderer.create(SURROUND, images).then(
      (created) => {
        // Unmounted while WebGL was starting (also React's development double mount).
        if (cancelled) return created.destroy();
        const lost = () => setStatus('lost');
        const restored = () => {
          setStatus('ready');
          playback.invalidate();
        };
        const { canvas: element } = created;
        element.addEventListener('webglcontextlost', lost);
        element.addEventListener('webglcontextrestored', restored);
        hostRef.current!.append(element);
        playback.setSink(created);
        onRenderer?.(created);
        setRenderer(created);
        setStats(created.stats());
        setStatus('ready');
        release = () => {
          element.removeEventListener('webglcontextlost', lost);
          element.removeEventListener('webglcontextrestored', restored);
          playback.setSink(null);
          onRenderer?.(null);
          setRenderer(null);
          created.destroy();
        };
      },
      (error: unknown) => {
        console.error('Falha ao iniciar o WebGL', error);
        if (!cancelled) setStatus('unavailable');
      },
    );
    return () => {
      cancelled = true;
      release();
    };
  }, [playback, images, onRenderer]);

  useEffect(() => {
    const element = hostRef.current!;
    const observer = new ResizeObserver(() => {
      setHost({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const backgrounds: readonly PreviewBackground[] = BACKGROUNDS[background];
  const grid = paneGrid(effects.length, backgrounds.length);
  const cell = { width: host.width / grid.columns, height: host.height / grid.rows };
  const largest = {
    width: Math.max(...effects.map((effect) => effect.canvas.width)),
    height: Math.max(...effects.map((effect) => effect.canvas.height)),
  };
  const scale = zoom === 'fit' ? fitZoom(cell, largest) : zoom;
  /** The middle of a view always shows some of the effect. */
  const within = (x: number, y: number, at = scale) => {
    const limit = (value: number, size: number) => Math.round(Math.min(size, Math.max(-size, value)));
    return { x: limit(x, (largest.width * at) / 2), y: limit(y, (largest.height * at) / 2) };
  };
  /** Keeps what is under `focus`, measured from the middle of a view, where it is. */
  const zoomTo = (next: number, focus = CENTRED) => {
    const ratio = next / scale;
    setPan(within(focus.x - (focus.x - pan.x) * ratio, focus.y - (focus.y - pan.y) * ratio, next));
    setZoom(next);
  };

  useEffect(() => {
    if (!renderer) return;
    renderer.resize(host.width, host.height, window.devicePixelRatio);
    playback.invalidate();
  }, [renderer, host, playback]);

  useEffect(() => {
    if (!renderer) return;
    renderer.setView({ ...options, backgrounds: BACKGROUNDS[background], pan, zoom: scale });
    playback.invalidate();
  }, [renderer, options, background, pan, scale, playback]);

  const larger = ZOOM_LEVELS.find((level) => level > scale);
  const smaller = ZOOM_LEVELS.findLast((level) => level < scale);

  const onWheel = useRef<(event: WheelEvent) => void>(() => {});
  useEffect(() => {
    onWheel.current = (event) => {
      event.preventDefault();
      const next = event.deltaY < 0 ? larger : smaller;
      if (next === undefined || event.deltaY === 0) return;
      const box = hostRef.current!.getBoundingClientRect();
      const inCell = (offset: number, size: number) => (offset % size) - size / 2;
      zoomTo(next, { x: inCell(event.clientX - box.left, cell.width), y: inCell(event.clientY - box.top, cell.height) });
    };
  });
  useEffect(() => {
    const element = hostRef.current!;
    // React listens passively, which would let the page react to the wheel too.
    const listener = (event: WheelEvent) => onWheel.current(event);
    element.addEventListener('wheel', listener, { passive: false });
    return () => element.removeEventListener('wheel', listener);
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!move || event.target !== event.currentTarget) return;
    event.preventDefault();
    setPan(within(pan.x + move[0]! * PAN_STEP, pan.y + move[1]! * PAN_STEP));
  };

  return (
    <section className="panel preview" aria-label={t.preview}>
      <div className="preview-tools">
        <div className="group">
          <button
            type="button"
            aria-label={t.zoomOut}
            title={t.zoomOut}
            disabled={smaller === undefined}
            onClick={() => smaller !== undefined && zoomTo(smaller)}
          >
            −
          </button>
          <output className="zoom" data-testid="zoom">
            {Math.round(scale * 100)}%
          </output>
          <button
            type="button"
            aria-label={t.zoomIn}
            title={t.zoomIn}
            disabled={larger === undefined}
            onClick={() => larger !== undefined && zoomTo(larger)}
          >
            +
          </button>
          <button
            type="button"
            aria-pressed={zoom === 'fit'}
            onClick={() => {
              setZoom('fit');
              setPan(CENTRED);
            }}
          >
            {t.zoomFit}
          </button>
          <button type="button" title={t.zoomActualHint} aria-pressed={zoom === 1} onClick={() => zoomTo(1)}>
            {t.zoomActual}
          </button>
        </div>
        <label className="group">
          {t.background}
          <select
            value={background}
            onChange={(event) => setBackground(event.target.value as BackgroundChoice)}
          >
            {(Object.keys(BACKGROUNDS) as BackgroundChoice[]).map((item) => (
              <option key={item} value={item}>
                {item === 'both' ? t.bothBackgrounds : t.backgrounds[item]}
              </option>
            ))}
          </select>
        </label>
        <CheckField
          label={t.smoothing}
          checked={options.smoothing}
          onApply={(smoothing) => setOptions({ ...options, smoothing })}
        />
        <CheckField
          label={t.origin}
          checked={options.showOrigin}
          onApply={(showOrigin) => setOptions({ ...options, showOrigin })}
        />
        {props.compare}
      </div>
      <div
        className="preview-host pannable"
        ref={hostRef}
        data-testid="preview-host"
        role="group"
        aria-label={t.previewArea}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setGrab({ x: event.clientX - pan.x, y: event.clientY - pan.y });
        }}
        onPointerMove={(event) => {
          if (grab) setPan(within(event.clientX - grab.x, event.clientY - grab.y));
        }}
        onPointerUp={() => setGrab(null)}
        onPointerCancel={() => setGrab(null)}
      >
        {effects.length * backgrounds.length > 1 && (
          <ul className="panes" style={{ gridTemplate: `repeat(${grid.rows}, 1fr) / repeat(${grid.columns}, 1fr)` }}>
            {(grid.rows > 1
              ? backgrounds.flatMap((item) => effects.map((effect) => ({ effect, item })))
              : effects.flatMap((effect) => backgrounds.map((item) => ({ effect, item })))
            ).map(({ effect, item }) => (
              <li key={`${effect.label}-${item}`}>
                <span>{[effects.length > 1 && effect.label, backgrounds.length > 1 && t.backgrounds[item]].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        )}
        {props.comparingWith !== null && (
          <p className="preview-label" role="status">
            {t.comparingWith(props.comparingWith)}
          </p>
        )}
        <p className="preview-info">
          {canvas.width} × {canvas.height} px{stats && ` · ${stats.backend}`}
        </p>
        {(status === 'unavailable' || status === 'lost') && (
          <p className="preview-message" role="alert">
            {status === 'lost' ? t.contextLost : t.noWebgl}
          </p>
        )}
      </div>
    </section>
  );
}
