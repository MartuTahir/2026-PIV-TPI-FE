/** Why a file or a link cannot be added, before anything is sent. */
export type NotebookUploadProblem = 'empty' | 'tooLarge' | 'notAccepted' | 'limitReached';

const ACCEPTED_EXTENSIONS: readonly string[] = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'csv',
  'txt',
  'md',
  'html',
  'png',
  'jpg',
  'jpeg',
  'webp',
];

/** The extensions the file picker offers; the backend checks the real content again. */
export const NOTEBOOK_ACCEPT = ACCEPTED_EXTENSIONS.map(extension => `.${extension}`).join(',');

/** Checks a file against the limits so the student hears about it without waiting for an upload. */
export function checkNotebookFile(
  file: Pick<File, 'name' | 'size'>,
  limits: { readonly maxFileBytes: number; readonly maxOwnSources: number },
  ownSources: number,
): NotebookUploadProblem | null {
  if (ownSources >= limits.maxOwnSources) return 'limitReached';
  if (file.size <= 0) return 'empty';
  if (file.size > limits.maxFileBytes) return 'tooLarge';
  const dot = file.name.lastIndexOf('.');
  const extension = dot < 0 ? '' : file.name.slice(dot + 1).toLowerCase();
  return ACCEPTED_EXTENSIONS.includes(extension) ? null : 'notAccepted';
}

/** Whether a text is an `http(s)` address the backend can try to read. */
export function isNotebookUrl(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}
