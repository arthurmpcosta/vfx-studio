import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { DecodedImages } from '../../renderer/assetTextures';
import {
  PreviewRenderer,
  type PreviewBackground,
  type PreviewView,
  type RendererStats,
} from '../../renderer/previewRenderer';
import type { PlaybackController } from '../playback';
import { t } from '../strings';
import { CheckField } from './fields';

const ZOOM_LEVELS = [0.25, 0.5, 1, 2, 3, 4, 6, 8] as const;
const BACKGROUNDS: readonly PreviewBackground[] = ['checker', 'dark', 'light'];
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
  canvas: Size;
  images: DecodedImages;
  /** Controls and label of the A/B comparison. */
  compare: ReactNode;
  comparingWith: string | null;
  onRenderer?: (renderer: PreviewRenderer | null) => void;
}) {
  const { playback, canvas, images, onRenderer } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const [renderer, setRenderer] = useState<PreviewRenderer | null>(null);
  const [status, setStatus] = useState<Status>('starting');
  const [stats, setStats] = useState<RendererStats | null>(null);
  const [host, setHost] = useState<Size>({ width: 1, height: 1 });
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [options, setOptions] = useState<Omit<PreviewView, 'zoom'>>({
    smoothing: false,
    background: 'checker',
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

  const scale = zoom === 'fit' ? fitZoom(host, canvas) : zoom;

  useEffect(() => {
    if (!renderer) return;
    renderer.resize(host.width, host.height, window.devicePixelRatio);
    playback.invalidate();
  }, [renderer, host, playback]);

  useEffect(() => {
    if (!renderer) return;
    renderer.setView({ ...options, zoom: scale });
    playback.invalidate();
  }, [renderer, options, scale, playback]);

  const larger = ZOOM_LEVELS.find((level) => level > scale);
  const smaller = ZOOM_LEVELS.findLast((level) => level < scale);

  return (
    <section className="panel preview" aria-label={t.preview}>
      <div className="preview-tools">
        <div className="group">
          <button
            type="button"
            aria-label={t.zoomOut}
            title={t.zoomOut}
            disabled={smaller === undefined}
            onClick={() => smaller !== undefined && setZoom(smaller)}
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
            onClick={() => larger !== undefined && setZoom(larger)}
          >
            +
          </button>
          <button type="button" aria-pressed={zoom === 'fit'} onClick={() => setZoom('fit')}>
            {t.zoomFit}
          </button>
        </div>
        <label className="group">
          {t.background}
          <select
            value={options.background}
            onChange={(event) => setOptions({ ...options, background: event.target.value as PreviewBackground })}
          >
            {BACKGROUNDS.map((item) => (
              <option key={item} value={item}>
                {t.backgrounds[item]}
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
      <div className="preview-host" ref={hostRef} data-testid="preview-host">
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
