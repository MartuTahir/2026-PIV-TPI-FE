import { platformOrganizationErrorStatus } from './platform-organizations.errors';

/** Image types and size users-service accepts for an organization logo (checked again there). */
export const LOGO_CONTENT_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
/** Value for the `accept` attribute of the file picker. */
export const LOGO_ACCEPT = LOGO_CONTENT_TYPES.join(',');

export type LogoFileProblem = 'type' | 'size';

/** Client-side check so the user hears about a bad file before any request (UX only). */
export function logoFileProblem(file: File): LogoFileProblem | null {
  if (!LOGO_CONTENT_TYPES.includes(file.type)) return 'type';
  if (file.size > LOGO_MAX_BYTES) return 'size';
  return null;
}

/** Longest side, in pixels, of the logo that gets uploaded: it never shows larger than this. */
export const LOGO_MAX_SIDE = 512;

/**
 * Shrinks the image so its longest side fits LOGO_MAX_SIDE, keeping the proportions and the type
 * (PNG and WebP keep their transparency). Returns the original file when it is already small, the
 * browser cannot decode it, or the result would not be lighter: users-service validates it anyway.
 */
export async function downscaleLogo(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = LOGO_MAX_SIDE / Math.max(bitmap.width, bitmap.height);
  if (scale >= 1) {
    bitmap.close();
    return file;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, file.type, 0.9));
    if (blob?.type !== file.type || blob.size >= file.size) return file;
    return new File([blob], file.name, { type: file.type });
  } catch {
    return file;
  } finally {
    bitmap.close();
  }
}

/** Translation key explaining why a logo upload or removal failed. */
export function logoUploadErrorKey(error: unknown): string {
  switch (platformOrganizationErrorStatus(error)) {
    case 400:
      return 'organization.platform.brand.logoErrorInvalid';
    case 403:
      return 'organization.platform.brand.logoErrorForbidden';
    case 503:
      return 'organization.platform.brand.logoErrorUnavailable';
    default:
      return 'organization.platform.brand.logoErrorFailed';
  }
}
