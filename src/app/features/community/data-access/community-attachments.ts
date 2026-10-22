import { AttachmentUploadItem } from './community.models';

/** Backend-enforced per-file limit, expressed in bytes so client and server agree exactly. */
export const COMMUNITY_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;

/** Backend-enforced number of attachments that may be registered on a single post. */
export const COMMUNITY_ATTACHMENT_MAX_COUNT = 10;

/** File suffixes supported by tpi-community attachment storage. */
export const COMMUNITY_ATTACHMENT_EXTENSIONS = [
  '.java',
  '.sql',
  '.txt',
  '.pdf',
  '.json',
  '.zip',
  '.png',
  '.jpg',
] as const;

export type AttachmentValidationError =
  | 'community.attachments.errors.unsupportedType'
  | 'community.attachments.errors.tooLarge'
  | 'community.attachments.errors.tooMany';

/** Returns the translated error key for a file that violates a client-side upload constraint. */
export function validateCommunityAttachment(
  file: File,
  currentCount: number,
): AttachmentValidationError | null {
  if (currentCount >= COMMUNITY_ATTACHMENT_MAX_COUNT) {
    return 'community.attachments.errors.tooMany';
  }
  if (file.size > COMMUNITY_ATTACHMENT_MAX_BYTES) {
    return 'community.attachments.errors.tooLarge';
  }
  const normalizedName = file.name.toLowerCase();
  if (!COMMUNITY_ATTACHMENT_EXTENSIONS.some(extension => normalizedName.endsWith(extension))) {
    return 'community.attachments.errors.unsupportedType';
  }
  return null;
}

/** Resolves a stable MIME type when browsers leave File.type empty for a supported extension. */
export function communityAttachmentContentType(file: File): string {
  if (file.type.trim()) return file.type;
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  const contentTypes: Record<string, string> = {
    '.java': 'text/x-java',
    '.sql': 'text/sql',
    '.txt': 'text/plain',
    '.pdf': 'application/pdf',
    '.json': 'application/json',
    '.zip': 'application/zip',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
  };
  return contentTypes[extension] ?? 'application/octet-stream';
}

/** Creates a fresh queued item so the UI never mutates a selected File object. */
export function createAttachmentUploadItem(
  file: File,
  id: string,
  currentCount = 0,
): AttachmentUploadItem {
  return {
    id,
    file,
    progress: 0,
    status: validateCommunityAttachment(file, currentCount) ? 'invalid' : 'queued',
    errorKey: validateCommunityAttachment(file, currentCount),
  };
}

/** Revalidates visible queue state after a selection or removal so resolved errors disappear. */
export function revalidateAttachmentQueue(
  items: readonly AttachmentUploadItem[],
  existingCount: number,
): AttachmentUploadItem[] {
  let acceptedCount = existingCount;
  return items.map(item => {
    if (item.status !== 'invalid' && item.status !== 'queued') {
      acceptedCount += 1;
      return item;
    }

    const errorKey = validateCommunityAttachment(item.file, acceptedCount);
    if (errorKey) {
      return { ...item, status: 'invalid', errorKey };
    }
    acceptedCount += 1;
    return { ...item, status: 'queued', errorKey: null };
  });
}
