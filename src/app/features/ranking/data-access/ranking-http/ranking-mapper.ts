import { AvatarConfig } from '../../../roadmap/data-access/avatar/avatar.models';
import { placeholderAvatar } from '../placeholder-avatar';
import { RankingAnonRow, RankingRow, RankingView, TiebreakCriterion } from '../ranking.models';
import { BackendRankingRow, BackendRankingView, BackendTiebreak } from './backend-ranking.dto';

/** What the session knows about the logged-in user, to complete their own row. */
export interface SelfProfile {
  id: string | null;
  name: string;
  lastName: string;
  fileNumber: string;
  avatar: AvatarConfig;
}

/**
 * Name shown for an identified row of somebody else. The ranking endpoint only returns the
 * student id; names, file numbers and avatars come from Users (T-24.3, not available yet).
 */
const UNKNOWN_NAME = 'Estudiante';

/** Characters of the student id shown in place of the last name, to tell rows apart. */
const SHORT_ID_LENGTH = 8;

const TIEBREAKS: Record<BackendTiebreak, TiebreakCriterion> = {
  badges: 'badges',
  lost_lives: 'lostLives',
  completed_exercises: 'completedExercises',
  shared: 'shared',
};

/** Fields every row has, identified or not. Lives and coins are not part of this endpoint. */
function statsOf(row: BackendRankingRow, avatar: AvatarConfig): Omit<RankingAnonRow, 'pseudonym'> {
  return {
    position: row.position,
    avatar,
    xpTotal: row.xpTotal,
    nodeLevel: row.stats.level,
    percentile: row.percentile,
    zone: row.zone,
    badges: row.stats.badges,
    lives: null,
    coins: null,
    lostLives: row.stats.lostLives,
    completedExercises: row.stats.completedExercises,
    mandatoryPassedPct: row.stats.mandatoryPassedPct,
    tiebreak: row.stats.tiebreak ? TIEBREAKS[row.stats.tiebreak] : null,
  };
}

function toIdentified(row: BackendRankingRow, studentId: string, self: SelfProfile): RankingRow {
  const mine = studentId === self.id;
  return {
    ...statsOf(row, mine ? self.avatar : placeholderAvatar(studentId)),
    studentId,
    name: mine ? self.name : UNKNOWN_NAME,
    lastName: mine ? self.lastName : studentId.slice(0, SHORT_ID_LENGTH),
    fileNumber: mine ? self.fileNumber : '',
  };
}

function toAnonymous(row: BackendRankingRow): RankingAnonRow {
  const pseudonym = row.pseudonym ?? '';
  return { ...statsOf(row, placeholderAvatar(pseudonym)), pseudonym };
}

function toRow(row: BackendRankingRow, self: SelfProfile): RankingRow | RankingAnonRow {
  return row.studentId ? toIdentified(row, row.studentId, self) : toAnonymous(row);
}

/**
 * Backend ranking to the front model. The server already trimmed it by role: this only renames
 * fields and fills what the endpoint does not bring (avatars and identity).
 */
export function toRankingView(view: BackendRankingView, self: SelfProfile): RankingView {
  if (view.role === 'STAFF') {
    return {
      role: 'TEACHER',
      rows: view.rows.map(row => toIdentified(row, row.studentId ?? '', self)),
      cutoffs: view.cutoffs,
      totalEnrolled: view.totalEnrolled,
    };
  }
  // In the student view the only identified row is the caller's own one.
  const own: SelfProfile = { ...self, id: view.me?.studentId ?? self.id };
  return {
    role: 'STUDENT',
    me: view.me ? toIdentified(view.me, own.id ?? '', own) : null,
    top3: view.top3.map(toAnonymous),
    bottom3: view.bottom3.map(toAnonymous),
    cutoffs: view.cutoffs
      ? { p90: toAnonymous(view.cutoffs.p90), p10: toAnonymous(view.cutoffs.p10) }
      : null,
    list: view.list.map(row => toRow(row, own)),
    totalEnrolled: view.totalEnrolled,
  };
}
