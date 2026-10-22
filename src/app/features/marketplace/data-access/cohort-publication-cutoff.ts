/** Exclusive midnight after the cohort's calendar endDate, in Buenos Aires (UTC-03). */
export function cohortPublicationCutoff(endDate: string | null | undefined): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(endDate ?? '');
  if (!match) return undefined;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return undefined;
  return new Date(date.getTime() + 27 * 60 * 60 * 1000);
}

/** Only whole minutes fit before the exclusive cutoff; missing context fails closed. */
export function remainingPublicationMinutes(
  endDate: string | null | undefined,
  now = new Date(),
): number {
  const cutoff = cohortPublicationCutoff(endDate);
  return cutoff ? Math.max(0, Math.floor((cutoff.getTime() - now.getTime()) / 60000)) : 0;
}
