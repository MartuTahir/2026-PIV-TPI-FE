/** The fields of a telemetry event the timeline reads. */
export interface TimelineEvent {
  readonly seq: number;
  readonly type: string;
  /** ISO-8601 time the browser recorded the event. */
  readonly clientTs: string;
}

/** One line of the timeline: one event, or a run of the same event type collapsed into one line. */
export interface TimelineRow<E extends TimelineEvent> {
  /** The events of the line, in time order (one unless the line is a collapsed run). */
  readonly events: readonly E[];
  readonly first: E;
  readonly last: E;
  readonly count: number;
}

/** The event type that repeats in bursts (focus back and forth) and is collapsed into one line. */
export const COLLAPSIBLE_EVENT_TYPE = 'WINDOW_FOCUS';

/**
 * The events in the order they happened: by `clientTs`, with `seq` breaking ties. The `seq` is the
 * order the server received them, and a resent batch can break it, so the time is what the
 * timeline shows. An event whose time does not parse goes by `seq`.
 * @param events the events of the attempt, in any order
 * @returns a new array in time order; the input is not changed
 */
export function orderTimeline<E extends TimelineEvent>(events: readonly E[]): E[] {
  return [...events].sort((a, b) => {
    const ta = Date.parse(a.clientTs);
    const tb = Date.parse(b.clientTs);
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
    return a.seq - b.seq;
  });
}

/**
 * Collapses each run of consecutive {@link COLLAPSIBLE_EVENT_TYPE} events into one row, so a burst
 * of hundreds of focus changes reads as one line with its count. Every event stays in its row
 * (`events`), so nothing is dropped from the evidence.
 * @param ordered the events already in time order (see {@link orderTimeline})
 * @returns one row per line of the timeline
 */
export function collapseTimeline<E extends TimelineEvent>(ordered: readonly E[]): TimelineRow<E>[] {
  const rows: TimelineRow<E>[] = [];
  for (const event of ordered) {
    const previous = rows[rows.length - 1];
    if (event.type === COLLAPSIBLE_EVENT_TYPE && previous?.first.type === COLLAPSIBLE_EVENT_TYPE) {
      const events = [...previous.events, event];
      rows[rows.length - 1] = { events, first: previous.first, last: event, count: events.length };
    } else {
      rows.push({ events: [event], first: event, last: event, count: 1 });
    }
  }
  return rows;
}
