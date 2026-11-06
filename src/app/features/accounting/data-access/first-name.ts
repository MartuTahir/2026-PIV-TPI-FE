/**
 * First given name of a person, for a greeting. `CurrentUser.firstName` holds every given name
 * ("Valentina Del Valle"), so only the first word is kept; the surname is never shown.
 * @param givenNames the given names as the session carries them
 * @returns the first name, or `null` when there is no usable name
 */
export function firstNameOf(givenNames: string | null | undefined): string | null {
  const [first] = (givenNames ?? '').trim().split(/\s+/);
  return first ? first : null;
}
