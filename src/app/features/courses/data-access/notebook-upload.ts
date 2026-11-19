/** Why a file or a link cannot be added, before anything is sent. */
export type NotebookUploadProblem =
  'empty' | 'tooLarge' | 'notAccepted' | 'limitReached' | 'fileLimitReached';

/**
 * Whether the student already has every own file the course allows. Notes and links do not count,
 * and a backend without the course limit (`maxFiles` missing) never says so.
 */
export function fileLimitReached(
  limits: { readonly maxFiles?: number },
  ownFiles: number,
): boolean {
  return limits.maxFiles !== undefined && ownFiles >= limits.maxFiles;
}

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

/**
 * The types the backend takes, as extensions (`.pdf`) and media types (`application/pdf`), in the
 * form of an `accept` list. Its own list wins; the fixed one covers the time before it answers.
 */
function acceptedTypes(fromBackend: readonly string[] | undefined): string[] {
  const types = (fromBackend ?? [])
    .map(type => type.trim().toLowerCase())
    .filter(type => type !== '')
    .map(type => (type.includes('/') || type.startsWith('.') ? type : `.${type}`));
  return types.length > 0 ? types : ACCEPTED_EXTENSIONS.map(extension => `.${extension}`);
}

/** The `accept` of the file picker; the backend checks the real content again. */
export function notebookAccept(fromBackend?: readonly string[]): string {
  return acceptedTypes(fromBackend).join(',');
}

/** Checks a file against the limits so the student hears about it without waiting for an upload. */
export function checkNotebookFile(
  file: Pick<File, 'name' | 'size'> & { readonly type?: string },
  limits: {
    readonly maxFileBytes: number;
    readonly maxOwnSources: number;
    readonly acceptedTypes?: readonly string[];
    readonly maxFiles?: number;
  },
  ownSources: number,
  ownFiles = 0,
): NotebookUploadProblem | null {
  if (ownSources >= limits.maxOwnSources) return 'limitReached';
  if (fileLimitReached(limits, ownFiles)) return 'fileLimitReached';
  if (file.size <= 0) return 'empty';
  if (file.size > limits.maxFileBytes) return 'tooLarge';
  const dot = file.name.lastIndexOf('.');
  const extension = dot < 0 ? '' : file.name.slice(dot).toLowerCase();
  const mediaType = (file.type ?? '').toLowerCase();
  const accepted = acceptedTypes(limits.acceptedTypes);
  const matches = accepted.some(type =>
    type.startsWith('.') ? type === extension : mediaType !== '' && type === mediaType,
  );
  return matches ? null : 'notAccepted';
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
