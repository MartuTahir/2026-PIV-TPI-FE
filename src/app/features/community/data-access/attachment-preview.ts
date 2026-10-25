import type { GenericIconName } from '@2026-p4-fe/ui';

/** How an attachment is previewed: complete image, plain-text block, or only a download chip. */
export type AttachmentPreviewKind = 'image' | 'text' | 'none';

/**
 * Extensions the backend signs a preview URL for. The kind comes from the extension, never from
 * `content_type`: the client chooses that one and the backend does not check it.
 */
const PREVIEW_KIND_BY_EXTENSION: Readonly<Record<string, AttachmentPreviewKind>> = {
  png: 'image',
  jpg: 'image',
  java: 'text',
  sql: 'text',
  json: 'text',
  txt: 'text',
};

/** Schemes a preview URL may use: the `/_s3` proxy signs `https://`, or `http://` on localhost. */
const PREVIEW_URL_SCHEMES: readonly string[] = ['https:', 'http:'];

/**
 * Lower-case extension of a file name, without the dot.
 * @param filename the file name
 * @returns the extension, or empty when the name has none
 */
export function fileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(dot + 1).toLowerCase() : '';
}

/**
 * How an attachment is previewed, decided by its extension (backend allowlist).
 * @param filename the file name of the attachment
 * @returns the preview kind
 */
export function attachmentPreviewKind(filename: string): AttachmentPreviewKind {
  return PREVIEW_KIND_BY_EXTENSION[fileExtension(filename)] ?? 'none';
}

/**
 * Keeps a preview URL only when it is an absolute `http(s)` URL, so a `javascript:` or `data:`
 * value never reaches an `src` or a `fetch`.
 * @param url the preview URL the backend sent
 * @returns the URL, or null when it is missing or unsafe
 */
export function safePreviewUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return PREVIEW_URL_SCHEMES.includes(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
}

/**
 * Formats a byte count as B, KB or MB.
 * @param bytes the size in bytes
 * @returns the size for people, or a dash when it is unreadable
 */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || isNaN(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Kit icon of an attachment, by extension.
 * @param filename the file name of the attachment
 * @returns the icon name
 */
export function attachmentIcon(filename: string): GenericIconName {
  const extension = fileExtension(filename);
  if (extension === 'pdf') return 'pdf';
  if (['zip', 'tar', 'gz', '7z', 'rar'].includes(extension)) return 'folder';
  if (attachmentPreviewKind(filename) === 'image') return 'eye';
  return 'scroll';
}
