import type { PublicationDraft } from '../export/plan';
import { checkIdentity, type PublicationIdentity } from '../interop/publication';

const KEY = 'vfx-studio.publications';
const MAX_ENTRIES = 200;

/** What this browser last published from a project. A reminder: the consumer's catalogue decides. */
export interface RememberedPublication extends PublicationIdentity {
  readonly publishedAt: string;
}

type Entries = Record<string, RememberedPublication>;

/** Where reminders live: never in the project, which knows nothing of who uses it. */
export type MemoryStorage = Pick<Storage, 'getItem' | 'setItem'>;

function isRemembered(value: unknown): value is RememberedPublication {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as RememberedPublication;
  return typeof entry.publishedAt === 'string' && checkIdentity(entry).length === 0;
}

/** Unreadable or foreign content counts as nothing remembered. */
function read(storage: MemoryStorage): Entries {
  try {
    const entries: unknown = JSON.parse(storage.getItem(KEY) ?? '{}');
    if (typeof entries !== 'object' || entries === null) return {};
    return Object.fromEntries(Object.entries(entries).filter(([, entry]) => isRemembered(entry)));
  } catch {
    return {};
  }
}

/** Storage may be full or blocked; publishing works without it. */
function write(storage: MemoryStorage, entries: Entries): void {
  try {
    storage.setItem(KEY, JSON.stringify(entries));
  } catch (error) {
    console.info('A identidade da publicação não foi lembrada', error);
  }
}

export function recall(storage: MemoryStorage, projectId: string): RememberedPublication | null {
  return read(storage)[projectId] ?? null;
}

export function remember(
  storage: MemoryStorage,
  projectId: string,
  { effectId, consumer, revision, baseRevision }: PublicationIdentity,
  publishedAt: string,
): void {
  const { [projectId]: _, ...others } = read(storage);
  const kept = Object.entries(others).slice(1 - MAX_ENTRIES);
  write(storage, {
    ...Object.fromEntries(kept),
    [projectId]: { effectId, consumer, revision, baseRevision, publishedAt },
  });
}

export function forget(storage: MemoryStorage, projectId: string): void {
  const { [projectId]: _, ...others } = read(storage);
  write(storage, others);
}

/** The next revision, supposing the last one was accepted and is active. */
export function nextDraft({ effectId, consumer, revision }: RememberedPublication): PublicationDraft {
  return { effectId, consumer, baseRevision: String(revision), revision: String(revision + 1) };
}
