/** Browser file access. Only plain text crosses this boundary. */

interface WritableFile {
  write(data: string): Promise<void>;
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

/**
 * Uses the native save dialog when the browser has one (Chrome/Edge), so success
 * means the file was written. Otherwise falls back to a download, whose outcome
 * the page cannot observe. Rejects if writing fails.
 */
export async function saveTextFile(fileName: string, text: string): Promise<SaveOutcome> {
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  if (!picker) {
    downloadText(fileName, text);
    return 'downloaded';
  }
  let handle: SaveHandle;
  try {
    handle = await picker.call(window, {
      suggestedName: fileName,
      types: [{ description: 'Projeto VFX Studio', accept: { 'application/json': ['.json'] } }],
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    throw error;
  }
  const file = await handle.createWritable();
  await file.write(text);
  await file.close();
  return 'written';
}

function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // The browser reads the blob asynchronously after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
