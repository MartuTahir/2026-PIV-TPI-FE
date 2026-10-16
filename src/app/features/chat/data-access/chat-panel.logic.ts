import type { ChatPanelTarget } from './chat-panel.models';
import type { ChatUnreadBreakdown, Conversation, CourseChannel } from './chat.models';

/** One course row of the floating chat panel, with its total unread count. */
export interface PanelCourse {
  /** Course identifier. */
  readonly id: string;
  /** Course base name, as the cohorts endpoint reports it. */
  readonly name: string;
  /** Unread messages of the course: its direct rooms plus its group channel. */
  readonly unread: number;
}

/** One row of the panel list: a direct room or the course group room. */
export interface PanelRow {
  /** Stable identity of the row: `direct:{conversationId}` or `course:{courseId}`. */
  readonly key: string;
  /** What the row opens when selected. */
  readonly target: ChatPanelTarget;
  /** Counterpart name, or null when the directory does not know them. */
  readonly title: string | null;
  /** Whether the row is the course group room. */
  readonly isGroup: boolean;
  /** Whether the counterpart holds the professor role. */
  readonly isProfessor: boolean;
  /** Members of the group room, or null for a direct room. */
  readonly memberCount: number | null;
  /** Unread messages of the row. */
  readonly unread: number;
}

/** Everything the individual tab needs to build its rows. */
export interface IndividualRowsArgs {
  /** Course whose direct rooms are listed. */
  readonly courseId: string;
  /** Signed-in person, excluded from the counterpart lookup. */
  readonly selfId: string;
  /** Every conversation the caller belongs to. */
  readonly conversations: readonly Conversation[];
  /** Unread count per channel id. */
  readonly unread: ReadonlyMap<string, number>;
  /** Directory lookup for a person name. */
  readonly nameOf: (userId: string) => string | null;
  /** Directory lookup for a person role. */
  readonly roleOf: (userId: string) => string | null;
}

/** Everything the group tab needs to build its row. */
export interface GroupRowsArgs {
  /** Course whose group room is listed. */
  readonly courseId: string;
  /** Group channel of the course, or null when the backend hides it. */
  readonly channel: CourseChannel | null;
  /** Unread count per channel id. */
  readonly unread: ReadonlyMap<string, number>;
}

/** Flattens the unread breakdown into a channel-id to count map. */
export function unreadByChannel(
  breakdown: ChatUnreadBreakdown | null,
): ReadonlyMap<string, number> {
  const map = new Map<string, number>();
  if (!breakdown) {
    return map;
  }
  for (const channel of breakdown.channels) {
    map.set(channel.channelId, channel.count);
  }
  return map;
}

/** Unread messages of one course: its direct rooms plus its group channel. */
export function courseUnread(
  courseId: string,
  conversations: readonly Conversation[],
  channels: ReadonlyMap<string, CourseChannel>,
  unread: ReadonlyMap<string, number>,
): number {
  let total = 0;
  for (const conversation of conversations) {
    if (conversation.courseId !== courseId || conversation.kind === 'GROUP') {
      continue;
    }
    total += unread.get(conversation.id) ?? 0;
  }
  const channel = channels.get(courseId);
  if (channel) {
    total += unread.get(channel.id) ?? 0;
  }
  return total;
}

/** Unread messages summed across every course except the selected one. */
export function otherCoursesUnread(
  selectedCourseId: string | null,
  courses: readonly PanelCourse[],
): number {
  let total = 0;
  for (const course of courses) {
    if (course.id === selectedCourseId) {
      continue;
    }
    total += course.unread;
  }
  return total;
}

/** Rows of the individual tab: one per direct room of the course. */
export function individualRows(args: IndividualRowsArgs): readonly PanelRow[] {
  const rows: PanelRow[] = [];
  for (const conversation of args.conversations) {
    if (conversation.courseId !== args.courseId || conversation.kind === 'GROUP') {
      continue;
    }
    const counterpartId = counterpartOf(conversation, args.selfId);
    rows.push({
      key: `direct:${conversation.id}`,
      target: { kind: 'direct', conversationId: conversation.id },
      title: counterpartId ? args.nameOf(counterpartId) : null,
      isGroup: false,
      isProfessor: counterpartId ? args.roleOf(counterpartId) === 'PROFESSOR' : false,
      memberCount: null,
      unread: args.unread.get(conversation.id) ?? 0,
    });
  }
  return rows.sort(compareRows);
}

/** Rows of the group tab: always exactly one row for the course. */
export function groupRows(args: GroupRowsArgs): readonly PanelRow[] {
  const channel = args.channel;
  return [
    {
      key: `course:${args.courseId}`,
      target: { kind: 'course', courseId: args.courseId },
      title: null,
      isGroup: true,
      isProfessor: false,
      memberCount: channel ? channel.members.length : null,
      unread: channel ? (args.unread.get(channel.id) ?? 0) : 0,
    },
  ];
}

/** Unread messages summed across every row of a tab. */
export function tabUnread(rows: readonly PanelRow[]): number {
  return rows.reduce((total, row) => total + row.unread, 0);
}

/** The other member of a one-to-one room, excluding the signed-in person. */
function counterpartOf(conversation: Conversation, selfId: string): string | null {
  return conversation.memberIds.find(memberId => memberId !== selfId) ?? null;
}

/** Unread first, then the counterpart name, and null names last. */
function compareRows(a: PanelRow, b: PanelRow): number {
  if (a.unread !== b.unread) {
    return b.unread - a.unread;
  }
  if (a.title === null && b.title === null) {
    return a.key.localeCompare(b.key);
  }
  if (a.title === null) {
    return 1;
  }
  if (b.title === null) {
    return -1;
  }
  const byTitle = a.title.localeCompare(b.title, 'es');
  return byTitle !== 0 ? byTitle : a.key.localeCompare(b.key);
}
