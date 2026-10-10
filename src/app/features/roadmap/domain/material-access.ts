import type { NodeMaterial } from '../data-access/roadmap/roadmap.models';

/** An access URL that expires in less than this is renewed before opening it (T-42.3). */
export const MATERIAL_URL_EXPIRY_MARGIN_MS = 30_000;

/**
 * Whether the signed URL of a material is expired, or about to be (within the margin), at `nowMs`.
 * The clock is a parameter so the rule is testable. A missing or unparsable expiry is not treated
 * as expired: the backend only omits it when the URL does not expire.
 */
export function isMaterialUrlExpired(
  expiresAt: string | undefined,
  nowMs: number,
  marginMs: number = MATERIAL_URL_EXPIRY_MARGIN_MS,
): boolean {
  if (!expiresAt) return false;
  const expiresAtMs = Date.parse(expiresAt);
  return Number.isNaN(expiresAtMs) ? false : expiresAtMs - nowMs < marginMs;
}

/** Only `https://` URLs are opened: any other scheme (`javascript:`, `data:`, `http:`) is discarded. */
export function isOpenableMaterialUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** The URL of a published material that is safe to open, if it has one. */
export function openableUrlOf(material: NodeMaterial | undefined): string | undefined {
  return material?.status === 'published' && isOpenableMaterialUrl(material.accessUrl)
    ? material.accessUrl
    : undefined;
}
