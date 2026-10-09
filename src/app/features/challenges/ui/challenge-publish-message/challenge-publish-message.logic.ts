import { formatDate } from '@angular/common';

export const CUSTOM_TEXT_MAX_LENGTH = 300;
export const TITLE_MAX_LENGTH = 100;
export const BODY_MAX_LENGTH = 512;
export const DUE_DATE_FORMAT = 'dd/MM/yyyy HH:mm';
const ELLIPSIS = '…';

/**
 * Strips HTML markup to plain text, mirroring the backend's
 * `HtmlSanitizer.stripToPlainText`: tags disappear entirely, not
 * HTML-escaped (`<b>Importante</b>` → `Importante`). Uses `DOMParser`
 * instead of `innerHTML` — a parsed document has no browsing context, so
 * `<script>` content never executes and resources are never fetched.
 *
 * `<script>`/`<style>` elements are removed before reading `textContent`:
 * unlike a whitelist-based HTML parser (e.g. the backend's Jsoup-based
 * sanitizer, which treats their contents as opaque data), a browser DOM
 * keeps a `<script>` tag's body as ordinary text nodes, so plain
 * `documentElement.textContent` would leak the raw script source into the
 * "sanitized" text even though it never executes.
 */
export function stripHtmlToPlainText(raw: string): string {
  if (!raw) return '';
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  doc.querySelectorAll('script, style').forEach(element => element.remove());
  return doc.documentElement?.textContent ?? '';
}

export function truncateWithEllipsis(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return value.slice(0, Math.max(0, maxLength - 1)) + ELLIPSIS;
}

/** Falls back to the raw value on an unparseable date, mirroring the pattern
 *  already used in admin-audit-table.component.ts, so a bad mock never throws. */
export function formatDueDate(dueDate: string | Date, locale: string): string {
  try {
    return formatDate(dueDate, DUE_DATE_FORMAT, locale);
  } catch {
    return String(dueDate);
  }
}

/**
 * Builds the fallback sentence used when the docente leaves no custom text,
 * mirroring `ChallengePublishNotificationService.composeBody`'s blank
 * branch: `Nuevo desafío: {title}. Fecha límite: {dueDate}`. Exposed on its
 * own so the field component can seed its editable text with the exact same
 * string it would otherwise show as a read-only fallback preview.
 */
export function buildFallbackMessage(
  title: string,
  dueDate: string | Date,
  locale: string,
): string {
  const cappedTitle = title.trim().slice(0, TITLE_MAX_LENGTH);
  const formattedDueDate = formatDueDate(dueDate, locale);
  return `Nuevo desafío: ${cappedTitle}. Fecha límite: ${formattedDueDate}`;
}

/**
 * Mirrors ChallengePublishNotificationService.composeBody on the backend:
 * - blank sanitized text  → `Nuevo desafío: {title}. Fecha límite: {dueDate}`
 * - non-blank text        → `{title} — {text} (Vence: {dueDate})`
 * - title capped at 100 chars (plain cut, no ellipsis)
 * - whole body capped at 512 chars, `…`-truncated if it overflows
 *
 * TODO: confirm exact truncation boundary against
 * ChallengePublishNotificationService's own tests — the backend source isn't
 * in this repo, so today's 512-with-ellipsis assumption is locked down by
 * this module's own unit tests instead of by reading the Java directly.
 */
export function composeNotificationBody(
  title: string,
  dueDate: string | Date,
  customText: string,
  locale: string,
): string {
  const cappedTitle = title.trim().slice(0, TITLE_MAX_LENGTH);
  const formattedDueDate = formatDueDate(dueDate, locale);
  const sanitizedText = stripHtmlToPlainText(customText).trim();

  const body = sanitizedText
    ? `${cappedTitle} — ${sanitizedText} (Vence: ${formattedDueDate})`
    : buildFallbackMessage(title, dueDate, locale);

  return truncateWithEllipsis(body, BODY_MAX_LENGTH);
}
