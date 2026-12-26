import { useEffect, useMemo, useRef, useState } from 'react';
import { Simulation } from '../../core/simulation/simulation';
import type { HexColor } from '../../model/fields';
import type { RecipeVersion } from '../../interop/recipe';
import { usedAssets, type Project } from '../../model/project';
import { blendingOf } from '../../export/metadata';
import {
  contractVersion,
  EXPORT_KINDS,
  EXPORT_LIMITS,
  ExportError,
  FRAME_ORDERS,
  planRaster,
  readIdentity,
  SHEET_SIDES,
  type ExportSettings,
  type RasterPlan,
} from '../../export/plan';
import { straightPixels, type PixelImage } from '../../export/png';
import { publicationV1Blockers } from '../../export/publication';
import { recipeLayers, recipeV1Blockers } from '../../export/recipe';
import { exportPublication, exportRaster, exportRecipe, frameFormat, type ExportProgress } from '../../export/runExport';
import { fileSlug } from '../../persistence/projectJson';
import { saveFile, type OutputFile } from '../../persistence/projectFiles';
import type { DecodedImages } from '../../renderer/assetTextures';
import type { FrameRenderer } from '../../renderer/frameRenderer';
import type { PreviewBackground } from '../../renderer/previewRenderer';
import { forget, recall, remember } from '../publicationMemory';
import { t } from '../strings';
import { CheckField, ColorField, NumberField, SelectField, TextField, type GestureHandlers, type NumberSpec } from './fields';
import { PublicationFields } from './PublicationFields';
import { useFrameRenderer } from './useFrameRenderer';

/** Nothing here enters the history. */
const NO_GESTURE: GestureHandlers = { begin: () => {}, end: () => {} };
const QUICK_SCALES = [0.5, 1, 2, 4] as const;
const PREVIEW_BACKGROUNDS: readonly PreviewBackground[] = ['checker', 'dark', 'light'];
/** The preview is redrawn while dragging; larger frames are shown reduced. */
const PREVIEW_SIDE = 1024;
const LARGE_EXPORT_BYTES = 2 ** 30;

export function defaultSettings(project: Project): ExportSettings {
  return {
    kind: 'image',
    contract: 'auto',
    scale: 1,
    smoothing: false,
    background: null,
    fps: 30,
    startMs: 0,
    endMs: project.durationMs,
    columns: 0,
    rows: 0,
    spacing: 0,
    padding: 0,
    order: 'rows',
    maxSidePx: 4096,
    prefix: fileSlug(project.metadata.name).slice(0, 64),
    firstNumber: 0,
    digits: 4,
    // Chosen for the consumer, never guessed from the project.
    publication: { effectId: '', consumer: '', baseRevision: '0', revision: '1' },
  };
}

function plan(project: Project, settings: ExportSettings, step: number): RasterPlan | string {
  try {
    return planRaster(project, settings, step);
  } catch (error) {
    if (error instanceof ExportError) return error.message;
    throw error;
  }
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const integer = (min: number, max: number): NumberSpec => ({ kind: 'number', min, max, integer: true });

export function ExportDialog(props: {
  project: Project;
  images: DecodedImages;
  /** Step shown by the preview when the dialog opened. */
  currentStep: number;
  settings: ExportSettings;
  onSettings: (settings: ExportSettings) => void;
  onClose: () => void;
}) {
  const { project, images, currentStep, settings, onClose } = props;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const running = useRef<AbortController | null>(null);
  const renderer = useFrameRenderer(images);
  const simulation = useMemo(() => new Simulation(project), [project]);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<OutputFile | null>(null);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  /** `null` shows the middle of the range: effects often start empty. */
  const [frameIndex, setFrameIndex] = useState<number | null>(null);
  const [backdrop, setBackdrop] = useState<PreviewBackground>('checker');
  const [additive, setAdditive] = useState(false);

  const isPublication = settings.kind === 'publication';
  /** Kinds that describe the effect instead of drawing it. */
  const isData = settings.kind === 'recipe' || isPublication;
  const { identity, issues: identityIssues } = readIdentity(settings.publication);
  const drawn = useMemo(() => recipeLayers(project), [project]);
  const nothingToPublish = isPublication && drawn.length === 0;
  /** What version 1 of the contract cannot carry. */
  const blockers = useMemo(
    () => (isPublication ? publicationV1Blockers(project) : isData ? recipeV1Blockers(project) : []),
    [project, isPublication, isData],
  );
  const version = contractVersion(settings.contract, blockers);
  const refusedVersion = isData && version === 1 && blockers.length > 0;
  const [remembered, setRemembered] = useState(() => recall(localStorage, project.projectId));
  const planned = useMemo(
    () => plan(project, isData ? { ...defaultSettings(project), kind: 'image' } : settings, currentStep),
    [project, settings, isData, currentStep],
  );
  const raster = typeof planned === 'string' ? null : planned;
  const busy = progress !== null;
  const blending = blendingOf(project, settings.background !== null && !isData);
  const frameCount = raster?.samples.length ?? 1;
  const shownIndex = Math.min(frameIndex ?? frameCount >> 1, frameCount - 1);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => {
      running.current?.abort();
      dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!raster || !renderer || renderer === 'unavailable' || running.current) return;
    const { width, height } = raster.frame;
    const reduction = Math.min(1, PREVIEW_SIDE / Math.max(width, height));
    simulation.seek(raster.samples[shownIndex]!.step);
    let image: PixelImage;
    try {
      renderer.setProject(project);
      image = renderer.draw(simulation.snapshot(), {
        ...frameFormat(raster),
        width: Math.max(1, Math.round(width * reduction)),
        height: Math.max(1, Math.round(height * reduction)),
      });
    } catch (error) {
      setMessage({ tone: 'error', text: t.export.previewFailed(messageOf(error)) });
      return;
    }
    const canvas = canvasRef.current!;
    canvas.width = image.width;
    canvas.height = image.height;
    // The values the file will hold, so what is seen here is what other programs show.
    canvas.getContext('2d')!.putImageData(new ImageData(straightPixels(image), image.width, image.height), 0, 0);
  }, [project, raster, renderer, simulation, shownIndex]);

  const set = (patch: Partial<ExportSettings>) => {
    setResult(null);
    setMessage(null);
    props.onSettings({ ...settings, ...patch });
    return [];
  };

  const save = async (file: OutputFile) => {
    try {
      const outcome = await saveFile(file);
      if (outcome === 'cancelled') return;
      if (isPublication) {
        remember(localStorage, project.projectId, identity, new Date().toISOString());
        setRemembered(recall(localStorage, project.projectId));
      }
      setResult(null);
      setMessage({ tone: 'info', text: outcome === 'written' ? t.export.written(file.name) : t.downloaded(file.name) });
    } catch (error) {
      console.error('Falha ao gravar a exportação', error);
      setMessage({ tone: 'error', text: t.export.writeFailed });
    }
  };

  const run = async () => {
    const abort = new AbortController();
    running.current = abort;
    setResult(null);
    setMessage(null);
    setProgress({ done: 0, total: 1 });
    let file: OutputFile;
    try {
      file = isPublication
        ? await exportPublication(project, identity, version)
        : isData
          ? await exportRecipe(project, settings.prefix, version)
          : await exportRaster(raster!, renderer as FrameRenderer, { signal: abort.signal, onProgress: setProgress });
      abort.signal.throwIfAborted();
    } catch (error) {
      if (abort.signal.aborted) setMessage({ tone: 'info', text: t.export.cancelled });
      else {
        console.error('Falha ao exportar', error);
        const reason = error instanceof RangeError ? t.export.outOfMemory : messageOf(error);
        setMessage({ tone: 'error', text: t.export.failed(reason) });
      }
      return;
    } finally {
      running.current = null;
      setProgress(null);
    }
    setResult(file);
    // Browsers only open the save dialog shortly after a click; later, the button asks for one.
    if (navigator.userActivation?.isActive ?? true) await save(file);
  };

  const cancelOrClose = () => {
    if (running.current) running.current.abort();
    else onClose();
  };

  const { canvas } = project;
  const ranged = settings.kind === 'sequence' || settings.kind === 'sheet';
  const unavailable = renderer === 'unavailable' && !isData;
  const warnings: string[] = [];
  if (raster && !isData) {
    if (raster.layout && raster.layout.sheets > 1) warnings.push(t.export.split(raster.layout.sheets));
    if (!settings.smoothing && !Number.isInteger(settings.scale)) warnings.push(t.export.unevenPixels);
    if (settings.kind === 'image' && currentStep === 0) warnings.push(t.export.emptyInstant);
    if (raster.totalBytes > LARGE_EXPORT_BYTES) warnings.push(t.export.large);
    if (settings.background === null) {
      if (blending.layers === 'add') warnings.push(t.export.additive);
      if (blending.layers === 'mixed') warnings.push(t.export.mixed);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="export"
      aria-labelledby="export-title"
      onCancel={(event) => {
        event.preventDefault();
        cancelOrClose();
      }}
    >
      <h2 id="export-title">{t.export.title(project.metadata.name)}</h2>
      <div className="tabs export-kinds">
        {EXPORT_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            disabled={busy}
            aria-pressed={settings.kind === kind}
            onClick={() => {
              setFrameIndex(null);
              set({ kind });
            }}
          >
            {t.export.kinds[kind]}
          </button>
        ))}
      </div>
      <p className="hint">{t.export.kindHints[settings.kind]}</p>

      <div className="export-body">
        <section className="fields" aria-label={t.export.preview}>
          <div className={`export-preview ${backdrop}`}>
            <canvas
              ref={canvasRef}
              data-testid="export-preview"
              className={`${settings.smoothing ? '' : 'pixelated'} ${additive && blending.recommended === 'add' ? 'additive' : ''}`}
            />
            {renderer === 'unavailable' && <p role="alert">{t.export.noWebgl}</p>}
          </div>
          {raster && ranged && (
            <label className="field">
              <span>{t.export.frameOf(shownIndex + 1, raster.samples.length)}</span>
              <input
                type="range"
                aria-label={t.export.shownFrame}
                disabled={busy}
                min={0}
                max={raster.samples.length - 1}
                value={shownIndex}
                onChange={(event) => setFrameIndex(Number(event.target.value))}
              />
            </label>
          )}
          <SelectField
            text={{ label: t.export.previewOver }}
            value={backdrop}
            options={PREVIEW_BACKGROUNDS}
            labels={t.backgrounds}
            onApply={(value) => {
              setBackdrop(value);
              return [];
            }}
          />
          {!isData && blending.recommended === 'add' && (
            <CheckField label={t.export.previewAdditive} checked={additive} onApply={setAdditive} />
          )}
        </section>

        <fieldset className="fields export-options" disabled={busy}>
          {!isData && (
            <>
              <div className="group" role="group" aria-label={t.export.scale}>
                {QUICK_SCALES.map((scale) => (
                  <button key={scale} type="button" aria-pressed={settings.scale === scale} onClick={() => set({ scale })}>
                    {String(scale).replace('.', ',')}×
                  </button>
                ))}
              </div>
              <div className="triple">
                <NumberField
                  text={{ label: t.export.scale, unit: '×' }}
                  value={settings.scale}
                  spec={{ kind: 'number', ...EXPORT_LIMITS.scale }}
                  gesture={NO_GESTURE}
                  onApply={(scale) => set({ scale })}
                />
                {(['width', 'height'] as const).map((side) => (
                  <NumberField
                    key={side}
                    text={{ label: t.export[side], unit: 'px' }}
                    value={Math.round(canvas[side] * settings.scale)}
                    spec={integer(
                      Math.ceil(canvas[side] * EXPORT_LIMITS.scale.min),
                      Math.min(EXPORT_LIMITS.frameSidePx, canvas[side] * EXPORT_LIMITS.scale.max),
                    )}
                    gesture={NO_GESTURE}
                    onApply={(value) => set({ scale: value / canvas[side] })}
                  />
                ))}
              </div>
              <SelectField
                text={{ label: t.assetFilter }}
                value={settings.smoothing ? 'linear' : 'nearest'}
                options={['nearest', 'linear']}
                onApply={(value) => set({ smoothing: value === 'linear' })}
              />
              <SelectField
                text={{ label: t.background }}
                value={settings.background ? 'solid' : 'transparent'}
                options={['transparent', 'solid']}
                labels={t.export.backgrounds}
                onApply={(value) => set({ background: value === 'solid' ? '#000000' : null })}
              />
              {settings.background && (
                <ColorField
                  text={{ label: t.export.backgroundColor }}
                  value={settings.background as HexColor}
                  gesture={NO_GESTURE}
                  onApply={(background) => set({ background })}
                />
              )}
              {ranged && (
                <NumberField
                  text={{ label: t.export.fps, unit: 'fps' }}
                  value={settings.fps}
                  spec={integer(1, project.simulationHz)}
                  slider={{ min: 1, max: 60, step: 1 }}
                  gesture={NO_GESTURE}
                  onApply={(fps) => set({ fps })}
                />
              )}
            </>
          )}
          {isData && (
            <>
              <SelectField
                text={{ label: t.export.contract.label }}
                value={String(settings.contract)}
                options={['auto', '1', '2']}
                labels={{ ...t.export.contract.options, auto: t.export.contract.automatic(blockers.length === 0 ? 1 : 2) }}
                onApply={(value) => set({ contract: value === 'auto' ? value : (Number(value) as RecipeVersion) })}
              />
              <p className="hint">{t.export.contract.hints[version]}</p>
            </>
          )}
          {isPublication ? (
            <>
              <PublicationFields value={settings.publication} onChange={(publication) => void set({ publication })} />
              {remembered && (
                <div className="remembered">
                  <p className="hint">{t.export.publication.remembered(remembered.effectId, remembered.consumer, remembered.revision)}</p>
                  <button
                    type="button"
                    onClick={() => {
                      forget(localStorage, project.projectId);
                      setRemembered(null);
                    }}
                  >
                    {t.export.publication.forget}
                  </button>
                </div>
              )}
            </>
          ) : (
            <details className="field-group">
              <summary>{t.advanced}</summary>
              <div className="fields">
                <TextField label={t.export.prefix} value={settings.prefix} onApply={(prefix) => {
                  const valid = /^[A-Za-z0-9_-]{1,64}$/.test(prefix);
                  return valid ? set({ prefix }) : [{ path: 'prefix', message: t.export.prefixProblem }];
                }} />
                {ranged && (
                  <div className="pair">
                    <NumberField
                      text={{ label: t.export.start, unit: 'ms' }}
                      value={settings.startMs}
                      spec={{ kind: 'number', min: 0, max: project.durationMs }}
                      gesture={NO_GESTURE}
                      onApply={(startMs) => set({ startMs })}
                    />
                    <NumberField
                      text={{ label: t.export.end, unit: 'ms' }}
                      value={settings.endMs}
                      spec={{ kind: 'number', min: 0, max: project.durationMs }}
                      gesture={NO_GESTURE}
                      onApply={(endMs) => set({ endMs })}
                    />
                  </div>
                )}
                {settings.kind === 'sequence' && (
                  <div className="pair">
                    <NumberField
                      text={{ label: t.export.firstNumber }}
                      value={settings.firstNumber}
                      spec={integer(0, 9999)}
                      gesture={NO_GESTURE}
                      onApply={(firstNumber) => set({ firstNumber })}
                    />
                    <NumberField
                      text={{ label: t.export.digits }}
                      value={settings.digits}
                      spec={integer(1, 8)}
                      gesture={NO_GESTURE}
                      onApply={(digits) => set({ digits })}
                    />
                  </div>
                )}
                {settings.kind === 'sheet' && (
                  <>
                    <div className="pair">
                      {(['columns', 'rows'] as const).map((field) => (
                        <NumberField
                          key={field}
                          text={{ label: t[field], unit: t.export.automatic }}
                          value={settings[field]}
                          spec={integer(0, EXPORT_LIMITS.columns)}
                          gesture={NO_GESTURE}
                          onApply={(value) => set({ [field]: value })}
                        />
                      ))}
                      {(['spacing', 'padding'] as const).map((field) => (
                        <NumberField
                          key={field}
                          text={{ label: t.export[field], unit: 'px' }}
                          value={settings[field]}
                          spec={integer(0, EXPORT_LIMITS.gapPx)}
                          gesture={NO_GESTURE}
                          onApply={(value) => set({ [field]: value })}
                        />
                      ))}
                    </div>
                    <SelectField
                      text={{ label: t.export.order }}
                      value={settings.order}
                      options={FRAME_ORDERS}
                      labels={t.export.orders}
                      onApply={(order) => set({ order })}
                    />
                    <SelectField
                      text={{ label: t.export.maxSide, unit: 'px' }}
                      value={String(settings.maxSidePx) as (typeof SHEET_SIDES)[number]}
                      options={SHEET_SIDES}
                      onApply={(side) => set({ maxSidePx: Number(side) })}
                    />
                  </>
                )}
              </div>
            </details>
          )}
        </fieldset>
      </div>

      <div className="export-summary" data-testid="export-summary">
        {typeof planned === 'string' ? (
          <p className="field-error" role="alert">
            {t.export.impossible(planned)}
          </p>
        ) : (
          <p>
            {isData
              ? t.export.recipeSummary(version, drawn.filter((layer) => layer.type !== 'group').length, usedAssets(project).length)
              : t.export.summary(planned)}
          </p>
        )}
        {nothingToPublish && (
          <p className="field-error" role="alert">
            {t.export.impossible(t.export.publication.nothingVisible)}
          </p>
        )}
        {refusedVersion && (
          <div className="field-error" role="alert">
            <p>{t.export.contract.refused}</p>
            <ul>
              {blockers.slice(0, 6).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
              {blockers.length > 6 && <li>{t.moreIssues(blockers.length - 6)}</li>}
            </ul>
          </div>
        )}
        {isPublication && identityIssues.length > 0 && <p className="hint">{t.export.publication.incomplete}</p>}
        {warnings.map((warning) => (
          <p key={warning} className="hint">
            {warning}
          </p>
        ))}
      </div>
      {progress && (
        <div className="export-progress">
          <progress aria-label={t.export.progress} max={progress.total} value={progress.done} />
          <span>{t.export.progressOf(progress.done, progress.total)}</span>
        </div>
      )}
      {message && (
        <p className={message.tone === 'error' ? 'field-error' : undefined} role={message.tone === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
      <div className="dialog-actions">
        {result && (
          <button type="button" className="primary" onClick={() => void save(result)}>
            {t.export.saveFile(result.data.size)}
          </button>
        )}
        <button type="button" onClick={cancelOrClose}>
          {busy ? t.export.cancel : t.export.close}
        </button>
        {!result && (
          <button
            type="button"
            className="primary"
            disabled={busy || !raster || (isPublication && identityIssues.length > 0) || nothingToPublish || refusedVersion || unavailable || (!isData && !renderer)}
            onClick={() => void run()}
          >
            {t.export.run}
          </button>
        )}
      </div>
    </dialog>
  );
}
