import type { ValidationIssue } from '../model/fields';
import type { Project } from '../model/project';
import { serializeProject } from '../persistence/projectJson';
import { applyCommand, type Command } from './commands';

const HISTORY_LIMIT = 200;

export interface EditorState {
  readonly project: Project;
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
  private savedText: string;
  private readonly listeners = new Set<() => void>();

  constructor(project: Project) {
    this.savedText = serializeProject(project);
    this.state = {
      project,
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

  /** Returns the problems of a rejected edit; the project is then unchanged. */
  dispatch(command: Command): readonly ValidationIssue[] {
    const result = applyCommand(this.state.project, command);
    if (!result.ok) return result.issues;
    if (sameContent(result.project, this.state.project)) return [];
    if (!this.gesture?.recorded) {
      this.past.push(this.state.project);
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
      this.future = [];
      if (this.gesture) this.gesture.recorded = true;
    }
    this.commit({ project: result.project });
    return [];
  }

  beginGesture(): void {
    this.gesture ??= { start: this.state.project, future: this.future, recorded: false };
  }

  endGesture(): void {
    const gesture = this.gesture;
    this.gesture = null;
    if (!gesture?.recorded || !sameContent(gesture.start, this.state.project)) return;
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
    this.savedText = serializeProject(project);
    this.commit({
      project,
      selectedLayerId: project.layers[0]!.id,
      loadCount: this.state.loadCount + 1,
    });
  }

  /** `text` is what was actually written, which may be older than the current project. */
  markSaved(text: string): void {
    this.savedText = text;
    this.commit({});
  }

  private commit(change: Partial<EditorState>): void {
    const next = { ...this.state, ...change };
    this.state = {
      ...next,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      dirty: serializeProject(next.project) !== this.savedText,
    };
    for (const listener of this.listeners) listener();
  }
}

/** Serialisation is canonical, so text comparison is semantic. */
function sameContent(a: Project, b: Project): boolean {
  return a === b || serializeProject(a) === serializeProject(b);
}
