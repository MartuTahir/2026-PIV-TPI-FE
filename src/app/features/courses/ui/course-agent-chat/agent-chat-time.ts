/** Formats the hour of a message as 24-hour time (`14:05`) in the given locale and local zone. */
export function messageClock(locale: string): (iso: string) => string {
  const format = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return iso => {
    // The backend sends microseconds; some browsers only read milliseconds.
    const date = new Date(iso.replace(/(\.\d{3})\d+/, '$1'));
    return Number.isNaN(date.getTime()) ? '' : format.format(date);
  };
}
