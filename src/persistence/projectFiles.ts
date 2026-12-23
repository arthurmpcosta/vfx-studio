/** Browser file access. Only finished files cross this boundary. */

interface WritableFile {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}
interface SaveHandle {
  createWritable(): Promise<WritableFile>;
}
interface SavePickerWindow {
  showSaveFilePicker?(options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }): Promise<SaveHandle>;
}

export type SaveOutcome = 'written' | 'downloaded' | 'cancelled';

export interface OutputFile {
  readonly name: string;
  readonly data: Blob;
  /** Shown in the save dialog. */
  readonly description: string;
}

/**
 * Uses the native save dialog when the browser has one (Chrome/Edge), so success
 * means the file was written. Otherwise falls back to a download, whose outcome
 * the page cannot observe. Rejects if writing fails.
 */
export async function saveFile({ name, data, description }: OutputFile): Promise<SaveOutcome> {
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  if (!picker) {
    download(name, data);
    return 'downloaded';
  }
  let handle: SaveHandle;
  try {
    handle = await picker.call(window, {
      suggestedName: name,
      types: [{ description, accept: { [data.type]: [name.slice(name.lastIndexOf('.'))] } }],
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    throw error;
  }
  const file = await handle.createWritable();
  await file.write(data);
  await file.close();
  return 'written';
}

function download(name: string, data: Blob): void {
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser reads the blob asynchronously after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
