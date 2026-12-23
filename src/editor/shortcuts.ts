export type Shortcut = 'undo' | 'redo' | 'toggle' | 'save' | 'open' | 'compare';

/** Controls where Space already has a native meaning; sliders do not use it. */
const USES_SPACE = 'input:not([type="range"]), select, textarea, button, summary';

const USES_LETTERS = 'input:not([type="range"], [type="checkbox"]), select, textarea';

export function shortcutFor(event: KeyboardEvent): Shortcut | null {
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (event.ctrlKey || event.metaKey) {
    if (event.altKey) return null;
    const key = event.key.toLowerCase();
    if (key === 's') return 'save';
    if (key === 'o') return 'open';
    // Unfinished typing keeps the text box's own undo.
    if (target?.dataset.draft === 'true') return null;
    if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
    if (key === 'y') return 'redo';
    return null;
  }
  if (event.key.toLowerCase() === 'b' && !event.altKey && !event.repeat && !target?.matches(USES_LETTERS)) return 'compare';
  return event.key === ' ' && !target?.matches(USES_SPACE) ? 'toggle' : null;
}
