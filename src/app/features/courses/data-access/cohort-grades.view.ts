import { CohortParticipant, isParticipantInactive } from './cohort-participant.models';
import {
  CourseGradeMatrix,
  CourseGradeMatrixCell,
  GradeCellState,
  GradebookCell,
  GradebookColumn,
  GradebookFilters,
  GradebookRoadmapDto,
  GradebookRow,
  GradebookStudent,
} from './cohort-grades.models';

/** Trimmed text, or null when it is missing or blank. */
const nonBlank = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
};

const byOrder = <T extends { sortOrder?: number | null }>(a: T, b: T): number =>
  (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER);

/**
 * Challenge columns of a cohort, in roadmap order (section, then node). A challenge placed in
 * several nodes keeps its first position and is mandatory when any of its nodes is.
 */
export function gradebookColumns(roadmap: GradebookRoadmapDto | null): GradebookColumn[] {
  const columns = new Map<string, GradebookColumn>();
  for (const section of [...(roadmap?.sections ?? [])].sort(byOrder)) {
    for (const node of [...(section.nodes ?? [])].sort(byOrder)) {
      const challengeId = node.challengeId?.trim();
      if (!challengeId) {
        continue;
      }
      const known = columns.get(challengeId);
      if (known) {
        known.mandatory ||= node.mandatory === true;
        continue;
      }
      columns.set(challengeId, {
        challengeId,
        title: nonBlank(node.name) ?? challengeId,
        sectionId: section.id,
        sectionName: section.name?.trim() ?? '',
        mandatory: node.mandatory === true,
        approvalThreshold: null,
      });
    }
  }
  return [...columns.values()];
}

/**
 * Columns Motor can grade. Motor drops drafts and challenges it cannot show, so a roadmap
 * node pointing to one of those is not a column; Motor's title and threshold win.
 */
export function gradedColumns(
  columns: GradebookColumn[],
  matrix: CourseGradeMatrix | null,
): GradebookColumn[] {
  if (!matrix) {
    return [];
  }
  const graded = new Map(matrix.challenges.map(challenge => [challenge.challengeId, challenge]));
  return columns
    .filter(column => graded.has(column.challengeId))
    .map(column => {
      const challenge = graded.get(column.challengeId);
      return {
        ...column,
        title: nonBlank(challenge?.title) ?? column.title,
        approvalThreshold: challenge?.approvalThreshold ?? null,
      };
    });
}

/** Validated, active students of the cohort, sorted by name. */
export function gradebookStudents(participants: CohortParticipant[]): GradebookStudent[] {
  return participants
    .filter(
      participant =>
        participant.role === 'STUDENT' &&
        participant.status?.trim().toUpperCase() === 'VALIDATED' &&
        !isParticipantInactive(participant.status),
    )
    .map(participant => ({
      userId: participant.userId,
      fullName: participantName(participant),
      studentNumber: nonBlank(participant.studentNumber),
      groupIds: participantGroupIds(participant),
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'es', { sensitivity: 'base' }));
}

function participantName(participant: CohortParticipant): string {
  const full = nonBlank(participant.fullName);
  if (full) {
    return full;
  }
  const parts = [participant.lastName, participant.firstName].map(nonBlank).filter(Boolean);
  return parts.length ? parts.join(', ') : participant.email;
}

function participantGroupIds(participant: CohortParticipant): string[] {
  const ids = new Set((participant.groups ?? []).map(group => group.id));
  if (participant.groupId) {
    ids.add(participant.groupId);
  }
  return [...ids];
}

/** Maps Motor's cell to what the professor needs to know; a missing cell was never started. */
export function gradeCellState(cell: CourseGradeMatrixCell | undefined): GradeCellState {
  if (!cell) {
    return 'notStarted';
  }
  if (cell.pendingCorrection) {
    return 'pendingCorrection';
  }
  if (cell.verdict === 'PASSED' || cell.status === 'COMPLETED') {
    return 'passed';
  }
  if (cell.verdict === 'FAILED' || cell.status === 'FAILED') {
    return 'failed';
  }
  return cell.status === 'IN_PROGRESS' ? 'inProgress' : 'notStarted';
}

/**
 * One row per validated student, in column order. Motor only reports students with attempts,
 * so the rest are not started; Motor rows of students no longer in the roster are dropped.
 */
export function gradebookRows(
  students: GradebookStudent[],
  columns: GradebookColumn[],
  matrix: CourseGradeMatrix | null,
): GradebookRow[] {
  const rowsByStudent = new Map((matrix?.rows ?? []).map(row => [row.studentId, row]));
  return students.map(student => {
    const row = rowsByStudent.get(student.userId);
    const cellsByChallenge = new Map((row?.cells ?? []).map(cell => [cell.challengeId, cell]));
    const cells: GradebookCell[] = columns.map(column => {
      const cell = cellsByChallenge.get(column.challengeId);
      return {
        challengeId: column.challengeId,
        score: cell?.countedScore ?? null,
        state: gradeCellState(cell),
      };
    });
    return {
      student,
      finalScore: row?.finalScore ?? null,
      status: row?.status ?? 'NOT_STARTED',
      cells,
      passedChallenges: cells.filter(cell => cell.state === 'passed').length,
      pendingCorrections: cells.filter(cell => cell.state === 'pendingCorrection').length,
    };
  });
}

/** Lower-cased text without accents, so "Pérez" matches "perez". */
const searchable = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Narrows the visible rows; filters never change a grade. */
export function filterGradebookRows(
  rows: GradebookRow[],
  filters: GradebookFilters,
): GradebookRow[] {
  const query = searchable(filters.search.trim());
  return rows.filter(
    row =>
      (!query ||
        searchable(row.student.fullName).includes(query) ||
        searchable(row.student.studentNumber ?? '').includes(query)) &&
      (!filters.groupId || row.student.groupIds.includes(filters.groupId)) &&
      (!filters.status || row.status === filters.status) &&
      (!filters.onlyPendingCorrection || row.pendingCorrections > 0),
  );
}

/** Score as shown to people: Motor's 0-100 scale, at most one decimal, in the active locale. */
export function formatGradeScore(score: number | null, locale: string): string | null {
  return score === null
    ? null
    : new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(score);
}

/** Challenge ids and the mandatory subset Motor needs to grade exactly the cohort's columns. */
export function gradebookScope(columns: GradebookColumn[]): {
  challengeIds: string[];
  mandatoryChallengeIds: string[];
} {
  return {
    challengeIds: columns.map(column => column.challengeId),
    mandatoryChallengeIds: columns
      .filter(column => column.mandatory)
      .map(column => column.challengeId),
  };
}
