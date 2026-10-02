/** Max length of `city`, counted after whitespace normalization (users-service `CITY_MAX_LENGTH`). */
export const CITY_MAX_LENGTH = 100;

/** Max length of `description`, counted after whitespace normalization (users-service `DESCRIPTION_MAX_LENGTH`). */
export const DESCRIPTION_MAX_LENGTH = 250;

/**
 * The caller's own extended profile, from GET /api/users/me/profile-details.
 *
 * The endpoint never answers 404: a field never set comes back `null`
 * (`false` for `emailVisibleToCourse`). The access timestamps stay `null`
 * until the first successful login.
 */
export interface ProfileDetails {
  /** ISO-3166-1 alpha-2 code. */
  country: string | null;
  city: string | null;
  /** IANA time zone id, e.g. `America/Argentina/Cordoba`. */
  timeZone: string | null;
  description: string | null;
  emailVisibleToCourse: boolean;
  firstAccessAt: string | null;
  lastAccessAt: string | null;
}

/**
 * Partial update for PATCH /api/users/me/profile-details: a field left out
 * keeps its current value. `city` and `description` are cleared by sending a
 * blank string; `country` and `timeZone` cannot be cleared, only changed.
 */
export interface UpdateProfileDetailsRequest {
  country?: string;
  city?: string;
  timeZone?: string;
  description?: string;
  emailVisibleToCourse?: boolean;
}

/** What the edit form holds; every text field is the raw input value. */
export interface ProfileDetailsFormValue {
  country: string;
  city: string;
  timeZone: string;
  description: string;
  emailVisibleToCourse: boolean;
}

/** Same whitespace rule as the backend: trim and collapse runs of whitespace. */
export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** Same rule as the backend: `<` followed by a letter, `/letter`, `!` or `?` is a tag. */
const HTML_TAG = /<(?:\/?[A-Za-z]|[!?])/;

/** Whether the text would be rejected by the backend for containing HTML. */
export function containsHtml(value: string): boolean {
  return HTML_TAG.test(value);
}

/**
 * Builds the PATCH body with only what changed, so an untouched field is never
 * re-sent. Returns `null` when nothing changed (no request needed).
 */
export function buildProfileDetailsUpdate(
  current: ProfileDetails,
  form: ProfileDetailsFormValue,
): UpdateProfileDetailsRequest | null {
  const body: UpdateProfileDetailsRequest = {};

  if (form.country && form.country !== current.country) body.country = form.country;
  if (form.timeZone && form.timeZone !== current.timeZone) body.timeZone = form.timeZone;

  const city = normalizeText(form.city);
  if (city !== (current.city ?? '')) body.city = city;

  const description = normalizeText(form.description);
  if (description !== (current.description ?? '')) body.description = description;

  if (form.emailVisibleToCourse !== current.emailVisibleToCourse) {
    body.emailVisibleToCourse = form.emailVisibleToCourse;
  }

  return Object.keys(body).length > 0 ? body : null;
}
