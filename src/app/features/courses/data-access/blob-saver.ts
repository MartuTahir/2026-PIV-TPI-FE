import { InjectionToken } from '@angular/core';

/**
 * Saves a Blob as a local file using an anchor download.
 */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Injection token so tests can swap the Blob->file persistence strategy.
 */
export const BLOB_SAVER = new InjectionToken<(blob: Blob, filename: string) => void>('BlobSaver', {
  factory: (): ((blob: Blob, filename: string) => void) => saveBlob,
});
