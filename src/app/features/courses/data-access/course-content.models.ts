/** Content kinds supported by the course-content API. */
export type CourseContentType = 'FILE' | 'LINK' | 'VIDEO_EXTERNAL';

/** A resource published in a cohort, optionally assigned to one section. */
export interface CourseContent {
  id: string;
  course_cohort_id: string;
  course_section_id: string | null;
  type: CourseContentType;
  title: string;
  external_url: string | null;
  file_name: string | null;
  content_type: string | null;
  size: number | null;
  status: 'PENDING' | 'READY';
  created_datetime: string;
}

interface PublishContentBase {
  title: string;
  course_section_id?: string;
}

export interface PublishExternalContentRequest extends PublishContentBase {
  type: 'LINK' | 'VIDEO_EXTERNAL';
  external_url: string;
}

export interface StartFileUploadRequest extends PublishContentBase {
  type: 'FILE';
  file_name: string;
  content_type: string;
  size: number;
}

export interface UploadInstruction {
  upload_url: string;
  content_type: string;
  expires_at: string;
}

export interface StartFileUploadResponse {
  content: CourseContent;
  upload: UploadInstruction;
}

export interface PublishExternalContentResponse {
  content: CourseContent;
}

/** Short-lived storage URL returned when a ready file is opened or downloaded. */
export interface CourseContentDownloadUrl {
  url: string;
  expires_at: string;
}

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const MIME_TYPES: Readonly<Record<string, string>> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
  txt: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

/** Gets the API-supported MIME type from a filename extension. */
export function mimeTypeFor(fileName: string): string | undefined {
  const extension = fileName.split('.').pop()?.toLowerCase();
  return extension ? MIME_TYPES[extension] : undefined;
}

/** Returns a UX validation message, if the selected file cannot be published. */
export function validateContentFile(file: File): string | undefined {
  if (file.size === 0) return 'El archivo no puede estar vacío.';
  if (file.size > MAX_FILE_SIZE) return 'El archivo no puede superar los 20 MB.';
  if (!mimeTypeFor(file.name)) return 'El tipo de archivo no está permitido.';
  return undefined;
}

/** Returns a UX validation message, if the supplied external URL is invalid. */
export function validateExternalUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? undefined
      : 'Ingresá una URL HTTP o HTTPS válida.';
  } catch {
    return 'Ingresá una URL válida.';
  }
}
