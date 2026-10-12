import { DecimalUsd } from './decimal-usd';

/**
 * Formatting helpers of the users consumption screen (Prompt 5, [3.7.0]).
 *
 * The llm-service returns every user with the money the course assigned to them. Professors do
 * not receive an allocation: the service sends `0.0000` in `allocated_usd` and `remaining_usd`,
 * which the screen must read as "not applicable" and never as a real zero balance. The screen
 * also abbreviates the UUIDs the service sends, because this service never resolves names.
 */

/** The value the service sends in the fields a professor does not have. */
export const NOT_APPLICABLE_AMOUNT = '0.0000';

/** Placeholder the screen shows where a professor has no money. */
export const NOT_APPLICABLE_LABEL = 'No aplica';

/** How many characters of the head of a UUID the abbreviation keeps. */
const UUID_PREFIX_LENGTH = 8;

/** Characters that separate the prefix of an abbreviated UUID from its ellipsis. */
const UUID_ELLIPSIS = '…';

/**
 * Whether a money value means "this role does not have this field", so the screen must not
 * read it as a real zero. A professor's `allocated_usd` and `remaining_usd` come in this value.
 *
 * @param amount amount the service sent.
 * @returns true when it is the sentinel professors bring.
 */
export function isNotApplicableAmount(amount: DecimalUsd): boolean {
  return amount === NOT_APPLICABLE_AMOUNT;
}

/**
 * Best representation of a user without exposing the whole id: the head of the UUID followed by
 * an ellipsis. The full id is kept for the `title`/`aria-label`, so it stays reachable.
 *
 * @param uuid id of the user as the service sent it.
 * @param visible characteres of the head to keep.
 * @returns the abbreviation.
 */
export function abbreviateUuid(uuid: string, visible: number = UUID_PREFIX_LENGTH): string {
  return uuid.length <= visible ? uuid : `${uuid.slice(0, visible)}${UUID_ELLIPSIS}`;
}
