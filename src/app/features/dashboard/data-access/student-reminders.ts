<<<<<<< HEAD
=======
import { parseMarketDateTime } from '../../marketplace/data-access/offer-publication';

>>>>>>> origin/develop
/** Close enough to deserve a line on the home. */
const CLOSING_HOURS = 48;
/** Only a good position is mentioned: the ranking must not discourage on arrival. */
const TOP_POSITIONS = 3;
const MAX_REMINDERS = 4;

export type ReminderKind = 'survey' | 'auction' | 'goal' | 'attendance' | 'ranking';

/** One line of "Para no perderte". */
export interface StudentReminder {
  readonly kind: ReminderKind;
  readonly params: Readonly<Record<string, string | number>>;
  readonly link: readonly string[];
}

export interface ReminderSources {
  readonly courseId: string | undefined;
  readonly courseName: string;
  readonly survey?: { subjectName: string } | null;
  readonly auction?: { endsAt?: string | null; lot?: { name?: string | null } | null } | null;
  readonly goals?: readonly { title: string; status: string; closesAt: string }[];
  readonly attendanceFlagged?: boolean;
  readonly position?: number | null;
}

/** Whole hours until an instant, or `null` when it passed or is not close yet. */
function hoursLeft(instant: string | null | undefined, now: number): number | null {
<<<<<<< HEAD
  const left = instant ? (Date.parse(instant) - now) / 3_600_000 : Number.NaN;
=======
  // tpi-market sends zoneless UTC: `Date.parse` would read it in the browser's zone.
  const left = ((parseMarketDateTime(instant)?.getTime() ?? Number.NaN) - now) / 3_600_000;
>>>>>>> origin/develop
  return left > 0 && left <= CLOSING_HOURS ? Math.ceil(left) : null;
}

/**
 * Picks what the student should not miss, most important first: what blocks them, then what is
 * about to close, then what is worth knowing. Anything without data adds no line.
 *
 * @param sources what the home could read
 * @param now current time, in milliseconds
 * @returns four lines at most
 */
export function studentReminders(sources: ReminderSources, now: number): StudentReminder[] {
  const { courseId, courseName } = sources;
  const list: StudentReminder[] = [];
  if (sources.survey) {
    list.push({
      kind: 'survey',
      params: { course: sources.survey.subjectName },
      link: ['/courses', 'surveys'],
    });
  }
  if (!courseId) return list;

  const auctionHours = hoursLeft(sources.auction?.endsAt, now);
  if (auctionHours !== null) {
    list.push({
      kind: 'auction',
      params: { name: sources.auction?.lot?.name ?? '', hours: auctionHours, course: courseName },
      link: ['/courses', courseId, 'market', 'auctions'],
    });
  }
  const closing = (sources.goals ?? [])
    .filter(goal => goal.status === 'OPEN' && hoursLeft(goal.closesAt, now) !== null)
    .sort((a, b) => a.closesAt.localeCompare(b.closesAt))[0];
  if (closing) {
    list.push({
      kind: 'goal',
      params: {
        name: closing.title,
        hours: hoursLeft(closing.closesAt, now) ?? 0,
        course: courseName,
      },
      link: ['/courses', courseId, 'market', 'goals'],
    });
  }
  if (sources.attendanceFlagged) {
    list.push({
      kind: 'attendance',
      params: { course: courseName },
      link: ['/courses', courseId, 'progress', 'attendance'],
    });
  }
  const position = sources.position;
  if (position && position <= TOP_POSITIONS) {
    list.push({
      kind: 'ranking',
      params: { position, course: courseName },
      link: ['/ranking', courseId],
    });
  }
  return list.slice(0, MAX_REMINDERS);
}
