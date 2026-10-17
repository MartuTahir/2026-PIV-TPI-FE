/**
 * Date helpers shared by the admin filters that talk to native date controls.
 * Both build their value in the browser's local time, which is what the
 * `date` and `datetime-local` inputs use, so a `min`/`max` comparison against
 * these strings matches what the user sees in the picker.
 */

/** Today's date as a `yyyy-MM-dd` value for a native `date` input, in local time. */
export function todayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Date one week (7 days) before now as a `yyyy-MM-dd` value for a native `date` input, in local time. */
export function weekAgoIsoDate(now: Date = new Date()): string {
  const past = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  return todayIsoDate(past);
}

/** Current instant as a `yyyy-MM-ddTHH:mm` value for a native `datetime-local` input, in local time. */
export function nowLocalDateTime(now: Date = new Date()): string {
  const hours = `${now.getHours()}`.padStart(2, '0');
  const minutes = `${now.getMinutes()}`.padStart(2, '0');
  return `${todayIsoDate(now)}T${hours}:${minutes}`;
}
