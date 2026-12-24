import type { ValidationIssue } from '../model/fields';
import { sameJson } from '../model/equality';
import type { Project } from '../model/project';
import { applyCommand, type Command } from './commands';

const HISTORY_LIMIT = 200;

/** Fixed state to compare the project with. Lives only in this session. */
export interface Reference {
  readonly project: Project;
  /** Show it with the seed of the open project, so only the settings differ. */
  readonly matchSeed: boolean;
}

export interface EditorState {
  readonly project: Project;
  readonly reference: Reference | null;
  /** What the preview plays: the project itself, or a view of the reference. */
  readonly shown: Project;
  /** The preview shows the reference (B) instead of the project (A). */
  readonly comparing: boolean;
  readonly selectedLayerId: string;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** The project differs from the last saved, opened or loaded content. */
  readonly dirty: boolean;
  /** Increments when another project is loaded, as opposed to edited. */
  readonly loadCount: number;
}

interface Gesture {
  readonly start: Project;
  readonly future: readonly Project[];
  recorded: boolean;
}

/**
 * Framework-free editor state. History keeps immutable projects. Edits made
 * between `beginGesture` and `endGesture` form a single history entry.
 */
export class EditorStore {
  private state: EditorState;
  private past: Project[] = [];
  private future: Project[] = [];
  private gesture: Gesture | null = null;
  private saved: Project;
  private readonly listeners = new Set<() => void>();

  constructor(project: Project) {
    this.saved = project;
    this.state = {
      project,
      reference: null,
      shown: project,
      comparing: false,
      selectedLayerId: project.layers[0]!.id,
      canUndo: false,
      canRedo: false,
      dirty: false,
      loadCount: 0,
    };
  }

  readonly getState = (): EditorState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /**
   * Returns the problems of a rejected edit; the project is then unchanged. Any edit
   * brings the preview back to the project, never to the reference.
   */
  dispatch(command: Command): readonly ValidationIssue[] {
    const result = applyCommand(this.state.project, command);
    if (!result.ok) return result.issues;
    if (sameJson(result.project, this.state.project)) return [];
    if (!this.gesture?.recorded) {
      this.past.push(this.state.project);
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
      this.future = [];
      if (this.gesture) this.gesture.recorded = true;
    }
    this.commit({
      project: result.project,
      ...(command.type === 'addLayer' && { selectedLayerId: command.layer.id }),
      ...(command.type === 'addEffect' && { selectedLayerId: command.layers.at(-1)?.id }),
    });
    return [];
  }

  beginGesture(): void {
    this.gesture ??= { start: this.state.project, future: this.future, recorded: false };
  }

  endGesture(): void {
    const gesture = this.gesture;
    this.gesture = null;
    if (!gesture?.recorded || !sameJson(gesture.start, this.state.project)) return;
    // Dragged back to where it began: nothing happened, so nothing to undo.
    this.past.pop();
    this.future = [...gesture.future];
    this.commit({ project: gesture.start });
  }

  undo(): void {
    this.endGesture();
    const previous = this.past.pop();
    if (!previous) return;
    this.future.push(this.state.project);
    this.commit({ project: previous });
  }

  redo(): void {
    this.endGesture();
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.state.project);
    this.commit({ project: next });
  }

  selectLayer(layerId: string): void {
    this.endGesture();
    if (this.state.project.layers.some((layer) => layer.id === layerId)) {
      this.commit({ selectedLayerId: layerId });
    }
  }

  /** Replaces the project and clears the history. */
  load(project: Project): void {
    this.gesture = null;
    this.past = [];
    this.future = [];
    this.saved = project;
    this.commit({
      project,
      selectedLayerId: project.layers[0]!.id,
      loadCount: this.state.loadCount + 1,
    });
  }

  /** `project` is what was actually written, which may be older than the current one. */
  markSaved(project: Project): void {
    this.saved = project;
    this.commit({});
  }

  /** Fixes a reference (B), or clears it with `null`. It is never edited afterwards. */
  setReference(project: Project | null): void {
    this.endGesture();
    const matchSeed = this.state.reference?.matchSeed ?? true;
    this.commit({ reference: project && { project, matchSeed }, comparing: false });
  }

  setMatchSeed(matchSeed: boolean): void {
    const { reference } = this.state;
    if (reference) this.commit({ reference: { ...reference, matchSeed } });
  }

  /** Switches the preview between the project (A) and the reference (B). */
  compare(comparing: boolean): void {
    this.endGesture();
    if (this.state.reference) this.commit({ comparing });
  }

  private commit(change: Partial<EditorState>): void {
    const previous = this.state;
    const next = { ...previous, ...change };
    const { project, reference } = next;
    const comparing = change.project ? false : next.comparing && reference !== null;
    this.state = {
      ...next,
      selectedLayerId: existingLayer(project, next.selectedLayerId, previous.project),
      comparing,
      shown: comparing ? shownReference(previous, reference!, project.seed) : project,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      dirty: !sameJson(project, this.saved),
    };
    for (const listener of this.listeners) listener();
  }
}

/** Keeps the selection, or picks the layer that took the place of a vanished one. */
function existingLayer(project: Project, layerId: string, previous: Project): string {
  if (project.layers.some((layer) => layer.id === layerId)) return layerId;
  const index = previous.layers.findIndex((layer) => layer.id === layerId);
  return project.layers[Math.min(Math.max(0, index), project.layers.length - 1)]!.id;
}

/** Reuses the current object when nothing changed, so the preview is not rebuilt. */
function shownReference(state: EditorState, reference: Reference, seed: number): Project {
  const { project, matchSeed } = reference;
  if (!matchSeed || project.seed === seed) return project;
  const adjusted = { ...project, seed };
  return state.comparing && sameJson(state.shown, adjusted) ? state.shown : adjusted;
}
