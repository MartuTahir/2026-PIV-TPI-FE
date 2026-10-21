/**
 * Shared contract between the forum form, the forum actions and the community page (HU-C2.1-T2).
 */

/** Editable fields of a forum, keyed as the form and the server errors refer to them. */
export type ForumFieldKey = 'title' | 'description' | 'displayOrder';

/** Per-field error messages as i18n keys (never raw backend text). */
export type ForumFieldErrors = Partial<Record<ForumFieldKey, string>>;

/** Values the forum form emits on submit; the page maps them to a create or update request. */
export interface ForumFormValue {
  title: string;
  description: string;
  displayOrder: number;
}

/** Longest title the backend accepts (VARCHAR(150) of forums.title). */
export const FORUM_TITLE_MAX_LENGTH = 150;

/** Frontend-only cap: the backend has no description limit (reported to the tpi-community team). */
export const FORUM_DESCRIPTION_MAX_LENGTH = 400;
