/**
 * Models and pure helpers for the academic content of a cohort (tpi-course):
 * files, links and external videos, in the cohort itself or in one of its sections.
 *
 * The backend speaks snake_case; the global case converter interceptor translates
 * the fields to and from the camelCase names used here.
 */

/** Kind of content: a file stored in the object storage, or an external address. */
export type CourseContentType = 'FILE' | 'LINK' | 'VIDEO_EXTERNAL';

/** PENDING while the file is being uploaded; READY once it is available. */
export type CourseContentStatus = 'PENDING' | 'READY';

/** Content as returned by GET /course-cohorts/{id}/contents. */
export interface CourseContent {
  id: string;
  courseCohortId: string;
  /** Null when the content belongs to the cohort itself. */
  courseSectionId: string | null;
  type: CourseContentType;
  title: string;
  /** Only for LINK and VIDEO_EXTERNAL. */
  externalUrl: string | null;
  /** Only for FILE. */
  fileName: string | null;
  /** Only for FILE. */
  contentType: string | null;
  /** Only for FILE, in bytes. */
  size: number | null;
  status: CourseContentStatus;
  createdDatetime: string;
}

/** Payload of POST /course-cohorts/{id}/contents. */
export interface CreateCourseContentRequest {
  type: CourseContentType;
  title: string;
  courseSectionId?: string;
  /** Required for LINK and VIDEO_EXTERNAL. */
  externalUrl?: string;
  /** Required for FILE. */
  fileName?: string;
  /** Required for FILE. */
  contentType?: string;
  /** Required for FILE, in bytes. */
  size?: number;
}

/** Where and how the browser uploads the bytes of a file. */
export interface CourseContentUpload {
  uploadUrl: string;
  /** The exact Content-Type the PUT must send: it is part of the signature. */
  contentType: string;
  expiresAt: string;
}

/** Answer of the publish endpoint; `upload` is only present for a FILE. */
export interface CourseContentCreated {
  content: CourseContent;
  upload?: CourseContentUpload | null;
}

/** Short-lived signed URL to read a file. */
export interface CourseContentDownload {
  url: string;
  expiresAt: string;
}

/** What the publish form hands over: the file or the address, not both. */
export interface CourseContentDraft {
  type: CourseContentType;
  title: string;
  file?: File;
  url?: string;
}

/** Content and destination selected in a presentation component and handled by its container. */
export interface SectionContentPublishRequest {
  draft: CourseContentDraft;
  courseSectionId: string;
}

/** Largest file the backend accepts, in bytes. */
export const MAX_CONTENT_FILE_BYTES = 20 * 1024 * 1024;

/** Largest file the backend accepts, in megabytes, for messages and the kit. */
export const MAX_CONTENT_FILE_MB = 20;

/** Maximum lengths accepted by the backend. */
export const CONTENT_TITLE_MAX_LENGTH = 200;
export const CONTENT_URL_MAX_LENGTH = 2048;

/** Accepted files: the MIME type each extension is sent under. */
const FILE_TYPES: readonly { mime: string; extensions: readonly string[] }[] = [
  { mime: 'application/pdf', extensions: ['pdf'] },
  {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    extensions: ['docx'],
  },
  {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extensions: ['xlsx'],
  },
  {
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    extensions: ['pptx'],
  },
  { mime: 'text/csv', extensions: ['csv'] },
  { mime: 'text/plain', extensions: ['txt'] },
  { mime: 'text/markdown', extensions: ['md', 'markdown'] },
  { mime: 'image/png', extensions: ['png'] },
  { mime: 'image/jpeg', extensions: ['jpg', 'jpeg'] },
  { mime: 'image/webp', extensions: ['webp'] },
];

/** Value for the `accept` attribute of a file picker. */
export const CONTENT_FILE_ACCEPT = FILE_TYPES.flatMap(type =>
  type.extensions.map(extension => `.${extension}`),
).join(',');

/** Lower-case extension of a file name, or an empty string when it has none. */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 || dot === fileName.length - 1 ? '' : fileName.slice(dot + 1).toLowerCase();
}

/**
 * MIME type to declare for a file name, or null when the type is not accepted.
 * It comes from the extension and not from `File.type` on purpose: browsers on
 * Windows report a CSV as `application/vnd.ms-excel`, which the backend rejects,
 * and the same value must be declared, signed and sent in the upload.
 */
export function mimeTypeFor(fileName: string): string | null {
  const extension = extensionOf(fileName);
  return FILE_TYPES.find(type => type.extensions.includes(extension))?.mime ?? null;
}

/**
 * Checks a file before asking for the upload URL. This is only for UX: the
 * backend is the authority and validates everything again.
 *
 * @returns the i18n key of an error message (it takes the `maxMb` param), or an empty
 * string when the file can be uploaded
 */
export function validateContentFile(file: File): string {
  if (file.size < 1) {
    return 'courses.content.errors.emptyFile';
  }
  if (mimeTypeFor(file.name) === null) {
    return 'courses.content.errors.fileType';
  }
  if (file.size > MAX_CONTENT_FILE_BYTES) {
    return 'courses.content.errors.fileTooLarge';
  }
  return '';
}

/**
 * Checks the address of a link or an external video. Only plain web addresses
 * are accepted: anything else (for example `javascript:`) would run in the
 * browser of whoever opens it.
 *
 * @returns the i18n key of an error message (it takes the `maxLength` param), or an empty
 * string when the address is valid
 */
export function validateExternalUrl(raw: string): string {
  const value = raw.trim();
  if (!value) {
    return 'courses.content.errors.urlRequired';
  }
  if (value.length > CONTENT_URL_MAX_LENGTH) {
    return 'courses.content.errors.urlTooLong';
  }
  if (/\s/.test(value)) {
    return 'courses.content.errors.urlSpaces';
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'courses.content.errors.urlInvalid';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'courses.content.errors.urlProtocol';
  }
  if (url.username || url.password) {
    return 'courses.content.errors.urlCredentials';
  }
  return '';
}

/** i18n key of the label of a content type, for the user. */
export function contentTypeLabel(type: CourseContentType): string {
  return `courses.content.types.${type}`;
}

/** Icon of a content item: a PDF, a video, a link or a generic file. */
export function contentIconName(item: CourseContent): 'pdf' | 'video' | 'link' | 'folder' {
  switch (item.type) {
    case 'VIDEO_EXTERNAL':
      return 'video';
    case 'LINK':
      return 'link';
    case 'FILE':
      return item.contentType === 'application/pdf' ? 'pdf' : 'folder';
  }
}

/** Human readable size: `850 B`, `12,5 KB` or `3,2 MB`. */
export function formatFileSize(bytes: number): string {
  const kilobyte = 1024;
  const megabyte = kilobyte * kilobyte;
  if (bytes < kilobyte) {
    return `${bytes} B`;
  }
  const format = (value: number): string => value.toFixed(1).replace('.', ',');
  return bytes < megabyte ? `${format(bytes / kilobyte)} KB` : `${format(bytes / megabyte)} MB`;
}

/** Host of an external address, to show next to its title; the whole value if it is not parseable. */
export function externalHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).host;
  } catch {
    return rawUrl;
  }
}
