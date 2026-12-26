import { useEffect, useMemo, useRef, useState } from 'react';
import { Simulation } from '../../core/simulation/simulation';
import { msToSteps } from '../../core/simulation/window';
import { straightPixels } from '../../export/png';
import type { HexColor } from '../../model/fields';
import type { Project } from '../../model/project';
import type { DecodedImages } from '../../renderer/assetTextures';
import { t } from '../strings';
import { NumberField, SelectField, type GestureHandlers } from './fields';
import { seconds } from './Timeline';
import { useFrameRenderer } from './useFrameRenderer';

const COUNTS = ['4', '6', '8', '12'] as const;
/** Same colours as the preview backgrounds. */
const BACKGROUNDS: Readonly<Record<'dark' | 'light', HexColor>> = { dark: '#07090c', light: '#d9dde2' };
/** Nothing here enters the history. */
const NO_GESTURE: GestureHandlers = { begin: () => {}, end: () => {} };

/** Steps in the middle of `count` equal parts of a range. */
export function representativeSteps(project: Project, startMs: number, endMs: number, count: number): readonly number[] {
  const steps = Array.from({ length: count }, (_, i) =>
    Math.max(1, msToSteps(startMs + ((i + 0.5) * (endMs - startMs)) / count, project.simulationHz)),
  );
  return [...new Set(steps)];
}

/** Instants of the project, and of the reference if there is one, over dark and light. */
export function FramesDialog(props: {
  project: Project;
  reference: Project | null;
  images: DecodedImages;
  onGo: (step: number) => void;
  onClose: () => void;
}) {
  const { project, reference, images, onGo, onClose } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const renderer = useFrameRenderer(images);
  const [count, setCount] = useState<(typeof COUNTS)[number]>('8');
  const [range, setRange] = useState({ startMs: 0, endMs: project.durationMs });
  const [drawn, setDrawn] = useState(0);
  const valid = range.endMs > range.startMs;
  const steps = useMemo(
    () => (valid ? representativeSteps(project, range.startMs, range.endMs, Number(count)) : []),
    [project, range, count, valid],
  );
  const rows = useMemo(
    () =>
      [
        { effect: t.showCurrent, source: project },
        ...(reference ? [{ effect: `B · ${reference.metadata.name}`, source: reference }] : []),
      ].flatMap(({ effect, source }) =>
        (['dark', 'light'] as const).map((background) => ({ effect, source, background })),
      ),
    [project, reference],
  );
  const total = rows.length * steps.length;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!renderer || renderer === 'unavailable') return;
    let stopped = false;
    const draw = async () => {
      const canvases = [...table.current!.querySelectorAll('canvas')];
      let done = 0;
      setDrawn(0);
      for (const [row, { source, background }] of rows.entries()) {
        const simulation = new Simulation(source);
        for (const [column, step] of steps.entries()) {
          // Lets the window answer between frames of a heavy effect.
          await new Promise((next) => setTimeout(next));
          if (stopped) return;
          simulation.seek(Math.min(step, simulation.durationSteps));
          renderer.setProject(source);
          const { width, height } = source.canvas;
          const image = renderer.draw(simulation.snapshot(), {
            width,
            height,
            smoothing: false,
            background: BACKGROUNDS[background],
          });
          const canvas = canvases[row * steps.length + column]!;
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d')!.putImageData(new ImageData(straightPixels(image), width, height), 0, 0);
          setDrawn(++done);
        }
      }
    };
    draw().catch((error: unknown) => console.error('Falha ao desenhar os quadros', error));
    return () => {
      stopped = true;
    };
  }, [renderer, rows, steps]);

  const bound = (name: 'startMs' | 'endMs', label: string) => (
    <NumberField
      text={{ label, unit: 'ms' }}
      value={range[name]}
      spec={{ kind: 'number', min: 0, max: project.durationMs }}
      gesture={NO_GESTURE}
      onApply={(value) => {
        setRange({ ...range, [name]: value });
        return [];
      }}
    />
  );
  return (
    <dialog
      ref={dialog}
      className="frames"
      aria-labelledby="frames-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="frames-title">{t.frames.title}</h2>
      <div className="frames-tools">
        <SelectField
          text={{ label: t.frames.count }}
          value={count}
          options={COUNTS}
          onApply={(value) => {
            setCount(value);
            return [];
          }}
        />
        {bound('startMs', t.frames.start)}
        {bound('endMs', t.frames.end)}
        <p className="hint">{t.frames.hint}</p>
      </div>
      {renderer === 'unavailable' && <p role="alert">{t.noWebgl}</p>}
      {!valid && (
        <p className="field-error" role="alert">
          {t.frames.invalidRange}
        </p>
      )}
      <div className="frames-scroll">
        <table ref={table}>
          <thead>
            <tr>
              <td />
              {steps.map((step) => (
                <th key={step} scope="col">
                  {seconds((step * 1000) / project.simulationHz, 3)} s
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ effect, background }) => (
              <tr key={`${effect}-${background}`}>
                <th scope="row">{t.frames.row(effect, t.backgrounds[background])}</th>
                {steps.map((step) => {
                  const label = t.frames.cell(seconds((step * 1000) / project.simulationHz, 3));
                  return (
                    <td key={step}>
                      <button type="button" aria-label={label} title={label} onClick={() => onGo(step)}>
                        <canvas className="pixelated" />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dialog-actions">
        <p className="muted" role="status">
          {drawn < total && t.frames.drawing(drawn, total)}
        </p>
        <button type="button" onClick={onClose}>
          {t.export.close}
        </button>
      </div>
    </dialog>
  );
}
