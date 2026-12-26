import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AssetImages } from '../../persistence/assetImages';
import type { Preset } from '../../presets/catalog';
import { PreviewRenderer, type PreviewBackground } from '../../renderer/previewRenderer';
import { PlaybackController } from '../playback';
import { t } from '../strings';
import { fitZoom } from './PreviewPanel';

const BACKGROUNDS: readonly PreviewBackground[] = ['dark', 'checker', 'light'];
const SURROUND = 0x12161b;

/**
 * Plays one library entry. The renderer, the simulation and the decoded images are its own,
 * apart from the editor's, and are released when it closes.
 */
export function LibraryPreview(props: { preset: Preset; thumbnail: string; reducedMotion: boolean }) {
  const { preset, thumbnail, reducedMotion } = props;
  const { project } = preset;
  const hostRef = useRef<HTMLDivElement>(null);
  const [playback] = useState(
    () =>
      new PlaybackController(project, {
        request: (callback) => requestAnimationFrame(callback),
        cancel: (handle) => cancelAnimationFrame(handle),
      }),
  );
  const images = useMemo(() => new AssetImages(), []);
  /** Images may finish decoding after the window closes: then they are released at once. */
  const closed = useRef(false);
  const [renderer, setRenderer] = useState<PreviewRenderer | 'unavailable' | null>(null);
  /** Entry on screen: the thumbnail covers the preview until its images are decoded. */
  const [shownId, setShownId] = useState<string | null>(null);
  const [host, setHost] = useState({ width: 1, height: 1 });
  const [background, setBackground] = useState<PreviewBackground>('dark');
  const { playing } = useSyncExternalStore(playback.subscribe, playback.getState);

  useEffect(() => {
    closed.current = false;
    let unmounted = false;
    let created: PreviewRenderer | null = null;
    PreviewRenderer.create(SURROUND, images).then(
      (ready) => {
        // Closed while WebGL was starting (also React's development double mount).
        if (unmounted) return ready.destroy();
        created = ready;
        hostRef.current!.append(ready.canvas);
        setRenderer(ready);
      },
      (error: unknown) => {
        console.error('Falha ao iniciar o WebGL', error);
        if (!unmounted) setRenderer('unavailable');
      },
    );
    return () => {
      closed.current = true;
      unmounted = true;
      playback.pause();
      playback.setSink(null);
      created?.destroy();
      setRenderer(null);
      images.keepOnly([]);
    };
  }, [playback, images]);

  useEffect(() => {
    if (!renderer || renderer === 'unavailable') return;
    let replaced = false;
    images.load(project.assets).then(
      () => {
        if (closed.current) return images.keepOnly([]);
        if (replaced) return;
        // The scene lets go of the previous images before they are released.
        renderer.setProject(project);
        images.keepOnly(project.assets);
        playback.load(project, !reducedMotion);
        if (reducedMotion) playback.seekTo(Math.round((preset.thumbnailMs * project.simulationHz) / 1000));
        setShownId(preset.id);
      },
      (error: unknown) => console.error('Falha ao abrir as imagens do preset', error),
    );
    return () => {
      replaced = true;
      playback.pause();
      playback.setSink(null);
      setShownId(null);
    };
  }, [renderer, preset, project, playback, images, reducedMotion]);

  useEffect(() => {
    const element = hostRef.current!;
    const observer = new ResizeObserver(() => {
      setHost({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    // Between two entries, `shownId` is still the previous one.
    if (!renderer || renderer === 'unavailable' || shownId !== preset.id) return;
    const zoom = fitZoom(host, project.canvas);
    renderer.resize(host.width, host.height, window.devicePixelRatio);
    renderer.setView({ zoom, smoothing: zoom < 1, backgrounds: [background], showOrigin: false, pan: { x: 0, y: 0 } });
    playback.setSink(renderer); // also asks for a redraw
  }, [renderer, shownId, preset, project, host, background, playback]);

  return (
    <div className="library-preview">
      <div className="preview-host" ref={hostRef} data-testid="library-preview" data-shown={shownId ?? ''}>
        {shownId !== preset.id && <img src={thumbnail} alt="" />}
        {renderer === 'unavailable' && <p className="preview-message">{t.library.noWebgl}</p>}
      </div>
      <div className="library-preview-tools">
        <button type="button" disabled={!shownId} onClick={() => playback.toggle()}>
          {playing ? t.pause : t.play}
        </button>
        <label className="group">
          {t.background}
          <select value={background} onChange={(event) => setBackground(event.target.value as PreviewBackground)}>
            {BACKGROUNDS.map((item) => (
              <option key={item} value={item}>
                {t.backgrounds[item]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
