import { msToSteps } from '../core/simulation/window';
import { checkIdentity, type PublicationIdentity } from '../interop/publication';
import type { RecipeVersion } from '../interop/recipe';
import type { HexColor, ValidationIssue } from '../model/fields';
import type { Project } from '../model/project';

/** What to export and how. Lives in the session: never stored in the project. */
export const EXPORT_KINDS = ['image', 'sequence', 'sheet', 'recipe', 'publication'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];
export const FRAME_ORDERS = ['rows', 'columns'] as const;
export type FrameOrder = (typeof FRAME_ORDERS)[number];
export const SHEET_SIDES = ['1024', '2048', '4096', '8192'] as const;

export interface FrameOptions {
  /** Output pixels per canvas pixel. */
  readonly scale: number;
  readonly smoothing: boolean;
  /** `null` keeps the background transparent. */
  readonly background: HexColor | null;
}

export interface RangeOptions {
  readonly fps: number;
  readonly startMs: number;
  readonly endMs: number;
}

export interface SheetOptions {
  /** 0 lets the layout choose. */
  readonly columns: number;
  readonly rows: number;
  /** Pixels between neighbouring frames. */
  readonly spacing: number;
  /** Pixels between the frames and all four edges of the sheet. */
  readonly padding: number;
  readonly order: FrameOrder;
  /** Largest width and height of one sheet. */
  readonly maxSidePx: number;
}

export interface NamingOptions {
  /** Letters, digits, "-" and "_". */
  readonly prefix: string;
  readonly firstNumber: number;
  readonly digits: number;
}

/** Identity of a publication as typed. It belongs to the consumer, so the project never holds it. */
export type PublicationDraft = Readonly<Record<keyof PublicationIdentity, string>>;

export function readIdentity({ effectId, consumer, revision, baseRevision }: PublicationDraft): {
  readonly identity: PublicationIdentity;
  /** When there are any, the identity must not be used. */
  readonly issues: readonly ValidationIssue[];
} {
  const integer = (typed: string) => (/^\d+$/.test(typed) ? Number(typed) : Number.NaN);
  const identity = { effectId, consumer, revision: integer(revision), baseRevision: integer(baseRevision) };
  return { identity, issues: checkIdentity(identity) };
}

export const EXPORT_LIMITS = {
  scale: { min: 0.05, max: 16 },
  frameSidePx: 4096,
  /** The whole 30 s at the simulation rate. */
  frames: 3600,
  /** Uncompressed pixels of a whole export: 4 GiB, the most one ZIP can describe. */
  totalBytes: 2 ** 32 - 1,
  columns: 256,
  gapPx: 256,
} as const;

/** Problem with the options, worded for the user. */
export class ExportError extends Error {}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export function frameSize(canvas: Size, scale: number): Size {
  const { min, max } = EXPORT_LIMITS.scale;
  if (!(scale >= min && scale <= max)) throw new ExportError(`a escala deve estar entre ${min} e ${max}`);
  const width = Math.max(1, Math.round(canvas.width * scale));
  const height = Math.max(1, Math.round(canvas.height * scale));
  if (Math.max(width, height) > EXPORT_LIMITS.frameSidePx) {
    throw new ExportError(`o quadro teria ${width} × ${height} px; o limite é ${EXPORT_LIMITS.frameSidePx} px de lado`);
  }
  return { width, height };
}

/** One instant of the effect. */
export interface FrameSample {
  /** Time since the start of the exported range. */
  readonly timeMs: number;
  /** Simulation step drawn for that time. */
  readonly step: number;
}

/**
 * Frames at t = i / fps from the start of the range, until its end, which is excluded.
 *
 * Step k of the simulation is what the preview shows from (k − 1)/hz to k/hz, so time t
 * falls on step floor(t × hz) + 1. Step 0 is the empty state before the effect and is
 * never exported; at 120 fps every other step appears exactly once.
 */
export function sampleFrames(project: Project, { fps, startMs, endMs }: RangeOptions): readonly FrameSample[] {
  const hz = project.simulationHz;
  if (!Number.isInteger(fps) || fps < 1 || fps > hz) throw new ExportError(`use de 1 a ${hz} quadros por segundo`);
  const first = msToSteps(Math.max(0, startMs), hz);
  const last = Math.min(msToSteps(endMs, hz), Math.max(1, msToSteps(project.durationMs, hz)));
  if (!(last > first)) throw new ExportError('o fim do intervalo deve vir depois do início');
  const count = Math.ceil(((last - first) * fps) / hz - 1e-9);
  if (count > EXPORT_LIMITS.frames) throw new ExportError(`o limite é de ${EXPORT_LIMITS.frames} quadros`);
  return Array.from({ length: count }, (_, i) => ({
    timeMs: (i * 1000) / fps,
    step: first + Math.floor((i * hz) / fps + 1e-9) + 1,
  }));
}

export interface SheetLayout {
  readonly columns: number;
  readonly rows: number;
  /** Size of every sheet: they are all equal, also when the last one is not full. */
  readonly width: number;
  readonly height: number;
  readonly sheets: number;
}

/**
 * Regular grid without rotation. With automatic columns and rows it looks for the
 * squarest sheet that fits; what does not fit goes to further sheets of the same size.
 */
export function layoutSheets(count: number, frame: Size, options: SheetOptions): SheetLayout {
  const { spacing, padding, maxSidePx } = options;
  const span = (cells: number, size: number) => cells * size + (cells - 1) * spacing + 2 * padding;
  const fitting = (size: number) => Math.floor((maxSidePx - 2 * padding + spacing) / (size + spacing));
  const maxColumns = Math.min(fitting(frame.width), EXPORT_LIMITS.columns);
  const maxRows = Math.min(fitting(frame.height), EXPORT_LIMITS.columns);
  if (maxColumns < 1 || maxRows < 1) {
    throw new ExportError(`um quadro de ${frame.width} × ${frame.height} px não cabe em uma folha de ${maxSidePx} px`);
  }
  if (options.columns > maxColumns) throw new ExportError(`cabem no máximo ${maxColumns} colunas em ${maxSidePx} px`);
  if (options.rows > maxRows) throw new ExportError(`cabem no máximo ${maxRows} linhas em ${maxSidePx} px`);

  const rowsFor = (columns: number) => options.rows || Math.min(maxRows, Math.ceil(count / columns));
  let columns = options.columns;
  if (!columns && options.rows) columns = Math.min(maxColumns, Math.ceil(count / options.rows));
  if (!columns) {
    let best = Infinity;
    for (let candidate = 1; candidate <= Math.min(maxColumns, count); candidate++) {
      const rows = rowsFor(candidate);
      const sheets = Math.ceil(count / (candidate * rows));
      const side = Math.max(span(candidate, frame.width), span(rows, frame.height));
      // Fewer sheets first, then the smallest side, then the fewest empty cells.
      const cost = sheets * 1e12 + side * 1e6 + (sheets * candidate * rows - count);
      if (cost < best) [best, columns] = [cost, candidate];
    }
  }
  const rows = rowsFor(columns);
  return {
    columns,
    rows,
    width: span(columns, frame.width),
    height: span(rows, frame.height),
    sheets: Math.ceil(count / (columns * rows)),
  };
}

export interface FramePlace {
  readonly sheet: number;
  readonly x: number;
  readonly y: number;
}

export function placeFrame(index: number, frame: Size, layout: SheetLayout, options: SheetOptions): FramePlace {
  const { columns, rows } = layout;
  const cell = index % (columns * rows);
  const [column, row] =
    options.order === 'rows' ? [cell % columns, Math.floor(cell / columns)] : [Math.floor(cell / rows), cell % rows];
  return {
    sheet: Math.floor(index / (columns * rows)),
    x: options.padding + column * (frame.width + options.spacing),
    y: options.padding + row * (frame.height + options.spacing),
  };
}

/** Format of recipes and publications. `auto` is the oldest one that loses nothing. */
export type ContractChoice = 'auto' | RecipeVersion;

/**
 * The version to write. `blockers` are what version 1 cannot say about the effect; asking
 * for it anyway is refused elsewhere, never turned into another version in silence.
 */
export function contractVersion(choice: ContractChoice, blockers: readonly string[]): RecipeVersion {
  return choice === 'auto' ? (blockers.length === 0 ? 1 : 2) : choice;
}

export interface ExportSettings extends FrameOptions, RangeOptions, SheetOptions, NamingOptions {
  readonly kind: ExportKind;
  readonly contract: ContractChoice;
  readonly publication: PublicationDraft;
}

/** Everything decided before the first pixel is drawn. */
export interface RasterPlan {
  readonly project: Project;
  readonly settings: ExportSettings;
  readonly kind: Exclude<ExportKind, 'recipe' | 'publication'>;
  readonly frame: Size;
  readonly samples: readonly FrameSample[];
  /** Only for sheets. */
  readonly layout: SheetLayout | null;
  /** Image files in order; for sequences, one per frame. */
  readonly files: readonly string[];
  /** Uncompressed size of all images. */
  readonly totalBytes: number;
  /** Most uncompressed pixels held at once: one frame plus, for sheets, one sheet. */
  readonly peakBytes: number;
}

const PREFIX_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/** `currentStep` is the step to export as a single image. Throws `ExportError`. */
export function planRaster(project: Project, settings: ExportSettings, currentStep: number): RasterPlan {
  const { kind, prefix, firstNumber, digits } = settings;
  if (kind === 'recipe' || kind === 'publication') throw new ExportError('este tipo não gera imagens');
  if (!PREFIX_PATTERN.test(prefix)) throw new ExportError('o nome deve ter até 64 letras sem acento, dígitos, "-" ou "_"');
  const frame = frameSize(project.canvas, settings.scale);
  const samples = kind === 'image' ? [{ timeMs: 0, step: currentStep }] : sampleFrames(project, settings);
  const layout = kind === 'sheet' ? layoutSheets(samples.length, frame, settings) : null;

  const numbered = (count: number, first: number, width: number) =>
    Array.from({ length: count }, (_, i) => `${prefix}_${String(first + i).padStart(width, '0')}.png`);
  let files: readonly string[] = [`${prefix}.png`];
  if (kind === 'sequence') files = numbered(samples.length, firstNumber, digits);
  else if (layout && layout.sheets > 1) files = numbered(layout.sheets, 1, 2);

  const frameBytes = frame.width * frame.height * 4;
  const image = layout ?? frame;
  const totalBytes = image.width * image.height * 4 * files.length;
  if (totalBytes > EXPORT_LIMITS.totalBytes) {
    throw new ExportError('a exportação passa de 4 GB de pixels; reduza a escala, o FPS ou o intervalo');
  }
  return {
    project,
    settings,
    kind,
    frame,
    samples,
    layout,
    files,
    totalBytes,
    peakBytes: frameBytes + (layout ? layout.width * layout.height * 4 : 0),
  };
}
